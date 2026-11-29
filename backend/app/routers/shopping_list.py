from datetime import date as dt_date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.shopping_list import ShoppingListItem
from app.schemas.shopping_list import (
    ShoppingListGenerateRequest,
    ShoppingListItemCreate,
    ShoppingListItemRead,
    ShoppingListItemUpdate,
    ShoppingListResponse,
)
from app.services import shopping_list as shopping_service

router = APIRouter(prefix="/api/shopping-list", tags=["shopping-list"])


@router.get("", response_model=ShoppingListResponse)
def get_shopping_list(
    week_start: dt_date = Query(...),
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    """Fetch saved shopping list items and skipped meal notes for a week."""
    return shopping_service.get_shopping_list(db, week_start)


@router.post("/generate", response_model=ShoppingListResponse)
def generate_shopping_list(
    payload: ShoppingListGenerateRequest,
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    """Generate/refresh shopping list items from active planned meals in the week."""
    return shopping_service.generate_shopping_list(
        db,
        payload.start_date,
        payload.end_date,
        include_past_days=payload.include_past_days,
    )


@router.post("/items", response_model=ShoppingListItemRead, status_code=status.HTTP_201_CREATED)
def add_manual_item(
    payload: ShoppingListItemCreate,
    db: Session = Depends(get_db),
) -> ShoppingListItemRead:
    """Add a manual extra item to the week's shopping list."""
    return shopping_service.add_manual_item(db, payload)


@router.patch("/items/{item_id}", response_model=ShoppingListItemRead)
def update_item(
    item_id: int,
    payload: ShoppingListItemUpdate,
    db: Session = Depends(get_db),
) -> ShoppingListItemRead:
    """Check or uncheck a shopping list item."""
    item = db.get(ShoppingListItem, item_id)
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    return shopping_service.toggle_item(db, item, payload.checked)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(item_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a shopping list item."""
    item = db.get(ShoppingListItem, item_id)
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    shopping_service.delete_item(db, item)


@router.post("/clear-checked")
def clear_checked(
    week_start: dt_date = Query(...),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    """Remove all checked items for the given week."""
    deleted = shopping_service.clear_checked_items(db, week_start)
    return {"deleted": deleted}
