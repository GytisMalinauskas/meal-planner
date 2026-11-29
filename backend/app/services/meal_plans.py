from datetime import date as dt_date

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.meal_plan import MealPlanEntry, PlannerColumn, SlotPlanMode
from app.models.recipe import Recipe
from app.schemas.meal_plan import (
    MealPlanEntryCreate,
    MealPlanEntryRead,
    MealPlanEntryUpdate,
    PlannerColumnCreate,
    PlannerColumnUpdate,
    SlotPlanModeUpdate,
)

DEFAULT_COLUMNS = [
    ("Together", 2, 0, True),
    ("Person 1", 1, 1, False),
    ("Person 2", 1, 2, False),
]


def ensure_default_columns(db: Session) -> None:
    """Seed initial Person 1 / Person 2 / Together columns if none exist yet."""
    count = db.scalar(select(func.count(PlannerColumn.id))) or 0
    if count == 0:
        for name, default_servings, sort_order, is_together in DEFAULT_COLUMNS:
            db.add(
                PlannerColumn(
                    name=name,
                    default_servings=default_servings,
                    sort_order=sort_order,
                    is_together=is_together,
                )
            )
        db.commit()


def list_columns(db: Session) -> list[PlannerColumn]:
    ensure_default_columns(db)
    stmt = select(PlannerColumn).order_by(PlannerColumn.sort_order, PlannerColumn.id)
    return list(db.scalars(stmt).all())


def get_column(db: Session, column_id: int) -> PlannerColumn | None:
    return db.get(PlannerColumn, column_id)


def create_column(db: Session, payload: PlannerColumnCreate) -> PlannerColumn:
    col = PlannerColumn(
        name=payload.name.strip(),
        default_servings=payload.default_servings,
        sort_order=payload.sort_order,
        is_together=payload.is_together,
    )
    db.add(col)
    db.commit()
    db.refresh(col)
    return col


def update_column(
    db: Session, column: PlannerColumn, payload: PlannerColumnUpdate
) -> PlannerColumn:
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        data["name"] = data["name"].strip()
    for field, value in data.items():
        setattr(column, field, value)
    db.commit()
    db.refresh(column)
    return column


def delete_column(db: Session, column: PlannerColumn) -> None:
    db.delete(column)
    db.commit()


def reorder_columns(db: Session, column_ids: list[int]) -> list[PlannerColumn]:
    """Update sort_order for all columns matching the given ID order."""
    columns_by_id = {col.id: col for col in db.scalars(select(PlannerColumn)).all()}
    for index, col_id in enumerate(column_ids):
        if col_id in columns_by_id:
            columns_by_id[col_id].sort_order = index
    db.commit()
    return list_columns(db)


def _to_entry_read(entry: MealPlanEntry) -> MealPlanEntryRead:
    recipe = entry.recipe
    return MealPlanEntryRead(
        id=entry.id,
        date=entry.date,
        meal_slot=entry.meal_slot,
        column_id=entry.column_id,
        recipe_id=entry.recipe_id,
        custom_meal_name=entry.custom_meal_name,
        servings_override=entry.servings_override,
        leftover_flag=entry.leftover_flag,
        recipe_title=recipe.title if recipe else None,
        has_ingredients=bool(recipe and len(recipe.ingredients) > 0),
    )


def list_entries(
    db: Session, start_date: dt_date | None = None, end_date: dt_date | None = None
) -> list[MealPlanEntryRead]:
    stmt = (
        select(MealPlanEntry)
        .options(selectinload(MealPlanEntry.recipe).selectinload(Recipe.ingredients))
        .order_by(MealPlanEntry.date, MealPlanEntry.id)
    )
    if start_date is not None:
        stmt = stmt.where(MealPlanEntry.date >= start_date)
    if end_date is not None:
        stmt = stmt.where(MealPlanEntry.date <= end_date)
    entries = list(db.scalars(stmt).all())
    return [_to_entry_read(e) for e in entries]


def get_entry(db: Session, entry_id: int) -> MealPlanEntry | None:
    stmt = (
        select(MealPlanEntry)
        .options(selectinload(MealPlanEntry.recipe).selectinload(Recipe.ingredients))
        .where(MealPlanEntry.id == entry_id)
    )
    return db.scalar(stmt)


def _effective_slot_mode(db: Session, target_date: dt_date, meal_slot: str) -> str | None:
    """Return explicit SlotPlanMode for (date, meal_slot), or infer from existing entries."""
    normalized_slot = meal_slot.strip().lower()
    explicit = db.get(SlotPlanMode, (target_date, normalized_slot))
    if explicit:
        return explicit.mode
    stmt = (
        select(PlannerColumn.is_together)
        .join(MealPlanEntry, MealPlanEntry.column_id == PlannerColumn.id)
        .where(
            MealPlanEntry.date == target_date,
            MealPlanEntry.meal_slot == normalized_slot,
        )
    )
    flags = list(db.scalars(stmt).all())
    if any(flags):
        return "together"
    if flags:
        return "separate"
    return None


def _validate_entry_against_slot_mode(
    db: Session, target_date: dt_date, meal_slot: str, column: PlannerColumn
) -> None:
    """Enforce mutual exclusion between 'together' and 'separate' per (date, meal_slot)."""
    mode = _effective_slot_mode(db, target_date, meal_slot)
    if mode == "together" and not column.is_together:
        raise ValueError(
            f"{meal_slot.capitalize()} on {target_date} is set to Together. Switch it to Separate first."
        )
    if mode == "separate" and column.is_together:
        raise ValueError(
            f"{meal_slot.capitalize()} on {target_date} is set to Separate. Switch it to Together first."
        )


def list_slot_modes(
    db: Session, start_date: dt_date | None = None, end_date: dt_date | None = None
) -> list[SlotPlanMode]:
    stmt = select(SlotPlanMode).order_by(SlotPlanMode.date, SlotPlanMode.meal_slot)
    if start_date is not None:
        stmt = stmt.where(SlotPlanMode.date >= start_date)
    if end_date is not None:
        stmt = stmt.where(SlotPlanMode.date <= end_date)
    return list(db.scalars(stmt).all())


def set_slot_mode(
    db: Session, target_date: dt_date, meal_slot: str, payload: SlotPlanModeUpdate
) -> SlotPlanMode:
    """Set a (date, meal_slot)'s mode ('together' or 'separate') without deleting existing meals."""
    normalized_slot = meal_slot.strip().lower()
    record = db.get(SlotPlanMode, (target_date, normalized_slot))
    if record:
        record.mode = payload.mode
    else:
        record = SlotPlanMode(date=target_date, meal_slot=normalized_slot, mode=payload.mode)
        db.add(record)

    db.commit()
    db.refresh(record)
    return record


def create_entry(db: Session, payload: MealPlanEntryCreate) -> MealPlanEntryRead:
    column = get_column(db, payload.column_id)
    assert column is not None
    normalized_slot = payload.meal_slot.strip().lower()
    target_mode = "together" if column.is_together else "separate"

    # Dropping or adding a meal to a column sets that (date, meal_slot)'s mode to match.
    record = db.get(SlotPlanMode, (payload.date, normalized_slot))
    if record:
        record.mode = target_mode
    else:
        db.add(SlotPlanMode(date=payload.date, meal_slot=normalized_slot, mode=target_mode))

    entry = MealPlanEntry(
        date=payload.date,
        meal_slot=normalized_slot,
        column_id=payload.column_id,
        recipe_id=payload.recipe_id,
        custom_meal_name=payload.custom_meal_name.strip() if payload.custom_meal_name else None,
        servings_override=payload.servings_override,
        leftover_flag=payload.leftover_flag,
    )
    db.add(entry)
    db.commit()
    reloaded = get_entry(db, entry.id)
    assert reloaded is not None
    return _to_entry_read(reloaded)


def update_entry(
    db: Session, entry: MealPlanEntry, payload: MealPlanEntryUpdate
) -> MealPlanEntryRead:
    data = payload.model_dump(exclude_unset=True)
    target_date = data.get("date", entry.date)
    target_slot = (data.get("meal_slot") or entry.meal_slot).strip().lower()
    target_col_id = data.get("column_id", entry.column_id)
    column = get_column(db, target_col_id)
    assert column is not None

    # Moving a meal across Together/Separate automatically switches the target slot's mode.
    if target_col_id != entry.column_id or target_date != entry.date or target_slot != entry.meal_slot:
        target_mode = "together" if column.is_together else "separate"
        record = db.get(SlotPlanMode, (target_date, target_slot))
        if record:
            record.mode = target_mode
        else:
            db.add(SlotPlanMode(date=target_date, meal_slot=target_slot, mode=target_mode))
    else:
        _validate_entry_against_slot_mode(db, target_date, target_slot, column)

    if "meal_slot" in data and data["meal_slot"] is not None:
        data["meal_slot"] = target_slot
    if "custom_meal_name" in data and data["custom_meal_name"] is not None:
        data["custom_meal_name"] = data["custom_meal_name"].strip() or None

    for field, value in data.items():
        setattr(entry, field, value)

    db.commit()
    reloaded = get_entry(db, entry.id)
    assert reloaded is not None
    return _to_entry_read(reloaded)


def delete_entry(db: Session, entry: MealPlanEntry) -> None:
    db.delete(entry)
    db.commit()


def clear_entries(
    db: Session,
    start_date: dt_date,
    end_date: dt_date,
    column_id: int | None = None,
) -> int:
    """Delete all meal plan entries in [start_date, end_date] (optionally for one column)."""
    stmt = select(MealPlanEntry).where(
        MealPlanEntry.date >= start_date,
        MealPlanEntry.date <= end_date,
    )
    if column_id is not None:
        stmt = stmt.where(MealPlanEntry.column_id == column_id)
    rows = list(db.scalars(stmt).all())
    for row in rows:
        db.delete(row)
    db.commit()
    return len(rows)


def bulk_restore_entries(
    db: Session, payloads: list[MealPlanEntryCreate]
) -> list[MealPlanEntryRead]:
    """Restore multiple cleared meal plan entries in one transaction."""
    created_ids: list[int] = []
    for p in payloads:
        entry = MealPlanEntry(
            date=p.date,
            meal_slot=p.meal_slot.strip().lower(),
            column_id=p.column_id,
            recipe_id=p.recipe_id,
            custom_meal_name=p.custom_meal_name.strip() if p.custom_meal_name else None,
            servings_override=p.servings_override,
            leftover_flag=p.leftover_flag,
        )
        db.add(entry)
        db.flush()
        created_ids.append(entry.id)
    db.commit()
    stmt = (
        select(MealPlanEntry)
        .options(selectinload(MealPlanEntry.recipe).selectinload(Recipe.ingredients))
        .where(MealPlanEntry.id.in_(created_ids))
    )
    return [_to_entry_read(e) for e in db.scalars(stmt).all()]
