from datetime import date as dt_date

from pydantic import BaseModel, ConfigDict, Field


class ShoppingListGenerateRequest(BaseModel):
    start_date: dt_date
    end_date: dt_date
    include_past_days: bool = False


class ShoppingListItemCreate(BaseModel):
    week_start: dt_date
    ingredient_name: str = Field(..., min_length=1, max_length=150)
    total_quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=50)


class ShoppingListItemUpdate(BaseModel):
    checked: bool


class ShoppingListItemRead(BaseModel):
    id: int
    week_start: dt_date
    ingredient_name: str
    total_quantity: float | None
    unit: str | None
    checked: bool
    is_manual: bool
    has_past_days: bool = False

    model_config = ConfigDict(from_attributes=True)


class SkippedMealNote(BaseModel):
    date: dt_date
    meal_slot: str
    column_name: str
    meal_name: str
    reason: str


class ShoppingListResponse(BaseModel):
    week_start: dt_date
    items: list[ShoppingListItemRead]
    skipped_meals: list[SkippedMealNote]
