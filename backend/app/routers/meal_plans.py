from datetime import date as dt_date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.meal_plan import (
    MealPlanEntryCreate,
    MealPlanEntryRead,
    MealPlanEntryUpdate,
    PlannerColumnCreate,
    PlannerColumnRead,
    PlannerColumnReorder,
    PlannerColumnUpdate,
)
from app.services import meal_plans as planner_service
from app.services import recipes as recipe_service

router = APIRouter(prefix="/api/planner", tags=["planner"])


@router.get("/columns", response_model=list[PlannerColumnRead])
def list_columns(db: Session = Depends(get_db)) -> list[PlannerColumnRead]:
    """List customizable planner columns (seeds defaults on first run)."""
    return planner_service.list_columns(db)


@router.post("/columns", response_model=PlannerColumnRead, status_code=status.HTTP_201_CREATED)
def create_column(
    payload: PlannerColumnCreate, db: Session = Depends(get_db)
) -> PlannerColumnRead:
    """Add a new planner column."""
    return planner_service.create_column(db, payload)


@router.put("/columns/reorder", response_model=list[PlannerColumnRead])
def reorder_columns(
    payload: PlannerColumnReorder, db: Session = Depends(get_db)
) -> list[PlannerColumnRead]:
    """Persist a new display order for planner columns."""
    return planner_service.reorder_columns(db, payload.column_ids)


@router.put("/columns/{column_id}", response_model=PlannerColumnRead)
def update_column(
    column_id: int, payload: PlannerColumnUpdate, db: Session = Depends(get_db)
) -> PlannerColumnRead:
    """Rename or update default servings/order for a planner column."""
    column = planner_service.get_column(db, column_id)
    if not column:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Column not found")
    return planner_service.update_column(db, column, payload)


@router.delete("/columns/{column_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_column(column_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a planner column and its entries."""
    column = planner_service.get_column(db, column_id)
    if not column:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Column not found")
    planner_service.delete_column(db, column)


@router.get("/entries", response_model=list[MealPlanEntryRead])
def list_entries(
    start_date: dt_date | None = Query(default=None),
    end_date: dt_date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[MealPlanEntryRead]:
    """List meal plan entries, optionally filtered to a week's date range."""
    return planner_service.list_entries(db, start_date=start_date, end_date=end_date)


@router.post("/entries", response_model=MealPlanEntryRead, status_code=status.HTTP_201_CREATED)
def create_entry(
    payload: MealPlanEntryCreate, db: Session = Depends(get_db)
) -> MealPlanEntryRead:
    """Add a meal (recipe or free-text) to a calendar cell."""
    if not planner_service.get_column(db, payload.column_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Column not found")
    if payload.recipe_id is not None and not recipe_service.get_recipe(db, payload.recipe_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return planner_service.create_entry(db, payload)


@router.put("/entries/{entry_id}", response_model=MealPlanEntryRead)
def update_entry(
    entry_id: int, payload: MealPlanEntryUpdate, db: Session = Depends(get_db)
) -> MealPlanEntryRead:
    """Update or move an existing meal plan entry."""
    entry = planner_service.get_entry(db, entry_id)
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")
    if payload.column_id is not None and not planner_service.get_column(db, payload.column_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Column not found")
    if payload.recipe_id is not None and not recipe_service.get_recipe(db, payload.recipe_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return planner_service.update_entry(db, entry, payload)


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: int, db: Session = Depends(get_db)) -> None:
    """Remove a meal plan entry."""
    entry = planner_service.get_entry(db, entry_id)
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")
    planner_service.delete_entry(db, entry)
