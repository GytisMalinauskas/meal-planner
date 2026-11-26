from datetime import date as dt_date

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.meal_plan import MealPlanEntry, PlannerColumn
from app.models.recipe import Recipe
from app.schemas.meal_plan import (
    MealPlanEntryCreate,
    MealPlanEntryRead,
    MealPlanEntryUpdate,
    PlannerColumnCreate,
    PlannerColumnUpdate,
)

DEFAULT_COLUMNS = [
    ("Person 1", 1, 0),
    ("Person 2", 1, 1),
    ("Together", 2, 2),
]


def ensure_default_columns(db: Session) -> None:
    """Seed initial Me / Girlfriend / Together columns if none exist yet."""
    count = db.scalar(select(func.count(PlannerColumn.id))) or 0
    if count == 0:
        for name, default_servings, sort_order in DEFAULT_COLUMNS:
            db.add(
                PlannerColumn(
                    name=name,
                    default_servings=default_servings,
                    sort_order=sort_order,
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


def create_entry(db: Session, payload: MealPlanEntryCreate) -> MealPlanEntryRead:
    entry = MealPlanEntry(
        date=payload.date,
        meal_slot=payload.meal_slot.strip().lower(),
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
    if "meal_slot" in data and data["meal_slot"] is not None:
        data["meal_slot"] = data["meal_slot"].strip().lower()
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
