from datetime import date as dt_date

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.meal_plan import MealPlanEntry, SlotPlanMode
from app.models.recipe import Recipe
from app.models.shopping_list import ShoppingListItem, ShoppingListWeek
from app.schemas.shopping_list import (
    ShoppingListItemCreate,
    ShoppingListResponse,
    SkippedMealNote,
)


def _resolve_active_entries(
    db: Session, start_date: dt_date, end_date: dt_date
) -> list[MealPlanEntry]:
    """Return all active entries in [start_date, end_date], respecting Together/Separate modes."""
    entries = list(
        db.scalars(
            select(MealPlanEntry)
            .options(
                selectinload(MealPlanEntry.column),
                selectinload(MealPlanEntry.recipe).selectinload(Recipe.ingredients),
            )
            .where(MealPlanEntry.date >= start_date, MealPlanEntry.date <= end_date)
            .order_by(MealPlanEntry.date, MealPlanEntry.id)
        ).all()
    )

    explicit_modes = {
        (m.date, m.meal_slot): m.mode
        for m in db.scalars(
            select(SlotPlanMode).where(
                SlotPlanMode.date >= start_date, SlotPlanMode.date <= end_date
            )
        ).all()
    }

    # Infer mode for slots without an explicit row (together takes precedence if present).
    slot_modes = dict(explicit_modes)
    for entry in entries:
        key = (entry.date, entry.meal_slot)
        if key not in slot_modes:
            slot_modes[key] = "together" if entry.column.is_together else "separate"
        elif key not in explicit_modes and entry.column.is_together:
            slot_modes[key] = "together"

    return [
        entry
        for entry in entries
        if (slot_modes.get((entry.date, entry.meal_slot)) == "together")
        == entry.column.is_together
    ]


def get_shopping_list(db: Session, week_start: dt_date) -> ShoppingListResponse:
    items = list(
        db.scalars(
            select(ShoppingListItem)
            .where(ShoppingListItem.week_start == week_start)
            .order_by(ShoppingListItem.checked, ShoppingListItem.ingredient_name, ShoppingListItem.id)
        ).all()
    )
    week_meta = db.get(ShoppingListWeek, week_start)
    skipped = [SkippedMealNote(**m) for m in (week_meta.skipped_meals if week_meta else [])]
    return ShoppingListResponse(week_start=week_start, items=items, skipped_meals=skipped)


def generate_shopping_list(
    db: Session,
    start_date: dt_date,
    end_date: dt_date,
    include_past_days: bool = False,
) -> ShoppingListResponse:
    """Aggregate & scale ingredients from active meals in [start_date, end_date]."""
    active_entries = _resolve_active_entries(db, start_date, end_date)
    today = dt_date.today()

    # Key: (lowercase name, lowercase unit) -> [display_name, total_qty_or_none, display_unit, has_past_days]
    aggregated: dict[tuple[str, str], list] = {}
    skipped: list[dict] = []

    for entry in active_entries:
        meal_name = entry.recipe.title if entry.recipe else (entry.custom_meal_name or "Meal")
        is_past = entry.date < today

        if is_past and not include_past_days:
            skipped.append(
                {
                    "date": entry.date.isoformat(),
                    "meal_slot": entry.meal_slot,
                    "column_name": entry.column.name,
                    "meal_name": meal_name,
                    "reason": "Past day",
                }
            )
            continue

        if entry.recipe is None:
            skipped.append(
                {
                    "date": entry.date.isoformat(),
                    "meal_slot": entry.meal_slot,
                    "column_name": entry.column.name,
                    "meal_name": meal_name,
                    "reason": "No recipe linked",
                }
            )
            continue

        if len(entry.recipe.ingredients) == 0:
            skipped.append(
                {
                    "date": entry.date.isoformat(),
                    "meal_slot": entry.meal_slot,
                    "column_name": entry.column.name,
                    "meal_name": meal_name,
                    "reason": "Recipe has no ingredients",
                }
            )
            continue

        target_servings = entry.servings_override or entry.column.default_servings
        base_servings = max(1, entry.recipe.base_servings)
        scale = target_servings / base_servings

        for ing in entry.recipe.ingredients:
            name_clean = ing.name.strip()
            unit_clean = ing.unit.strip() if ing.unit else None
            key = (name_clean.lower(), (unit_clean or "").lower())
            scaled_qty = ing.quantity * scale if ing.quantity is not None else None

            if key not in aggregated:
                aggregated[key] = [name_clean, scaled_qty, unit_clean, is_past]
            else:
                existing_qty = aggregated[key][1]
                if existing_qty is not None and scaled_qty is not None:
                    aggregated[key][1] = existing_qty + scaled_qty
                elif existing_qty is None:
                    aggregated[key][1] = scaled_qty
                if is_past:
                    aggregated[key][3] = True

    # Clear previous auto-generated items for this week (keep manual items).
    old_generated = list(
        db.scalars(
            select(ShoppingListItem).where(
                ShoppingListItem.week_start == start_date,
                ShoppingListItem.is_manual.is_(False),
            )
        ).all()
    )
    for row in old_generated:
        db.delete(row)

    for _, (name, total_qty, unit, has_past) in sorted(aggregated.items(), key=lambda x: x[0]):
        rounded_qty = round(total_qty, 2) if total_qty is not None else None
        db.add(
            ShoppingListItem(
                week_start=start_date,
                ingredient_name=name,
                total_quantity=rounded_qty,
                unit=unit,
                checked=False,
                is_manual=False,
                has_past_days=has_past,
            )
        )

    week_meta = db.get(ShoppingListWeek, start_date)
    if week_meta:
        week_meta.skipped_meals = skipped
    else:
        db.add(ShoppingListWeek(week_start=start_date, skipped_meals=skipped))

    db.commit()
    return get_shopping_list(db, start_date)


def add_manual_item(db: Session, payload: ShoppingListItemCreate) -> ShoppingListItem:
    item = ShoppingListItem(
        week_start=payload.week_start,
        ingredient_name=payload.ingredient_name.strip(),
        total_quantity=payload.total_quantity,
        unit=payload.unit.strip() if payload.unit else None,
        checked=False,
        is_manual=True,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def toggle_item(db: Session, item: ShoppingListItem, checked: bool) -> ShoppingListItem:
    item.checked = checked
    db.commit()
    db.refresh(item)
    return item


def delete_item(db: Session, item: ShoppingListItem) -> None:
    db.delete(item)
    db.commit()


def clear_checked_items(db: Session, week_start: dt_date) -> int:
    rows = list(
        db.scalars(
            select(ShoppingListItem).where(
                ShoppingListItem.week_start == week_start,
                ShoppingListItem.checked.is_(True),
            )
        ).all()
    )
    for row in rows:
        db.delete(row)
    db.commit()
    return len(rows)
