from datetime import date as dt_date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PlannerColumnBase(BaseModel):
    """Shared fields for a customizable planner column."""

    name: str = Field(..., min_length=1, max_length=80)
    default_servings: int = Field(default=1, ge=1)
    sort_order: int = Field(default=0)
    is_together: bool = False


class PlannerColumnCreate(PlannerColumnBase):
    pass


class PlannerColumnUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    default_servings: int | None = Field(default=None, ge=1)
    sort_order: int | None = None
    is_together: bool | None = None


class PlannerColumnRead(PlannerColumnBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class PlannerColumnReorder(BaseModel):
    """Ordered list of column IDs to persist drag-and-drop order."""

    column_ids: list[int] = Field(..., min_length=1)


class SlotPlanModeUpdate(BaseModel):
    """Payload to set whether a (date, meal_slot) is 'together' or 'separate'."""

    mode: Literal["together", "separate"]


class SlotPlanModeRead(BaseModel):
    date: dt_date
    meal_slot: str
    mode: Literal["together", "separate"]

    model_config = ConfigDict(from_attributes=True)


class MealPlanClearRequest(BaseModel):
    """Payload to clear meal plan entries in a date range."""

    start_date: dt_date
    end_date: dt_date
    column_id: int | None = None


class MealPlanEntryCreate(BaseModel):
    """Payload to add a meal to a calendar cell (recipe or custom text)."""

    date: dt_date
    meal_slot: str = Field(default="dinner", min_length=1, max_length=30)
    column_id: int
    recipe_id: int | None = None
    custom_meal_name: str | None = Field(default=None, max_length=200)
    servings_override: int | None = Field(default=None, ge=1)
    leftover_flag: bool = False

    @model_validator(mode="after")
    def require_recipe_or_custom_name(self) -> "MealPlanEntryCreate":
        if self.recipe_id is None and not (self.custom_meal_name and self.custom_meal_name.strip()):
            raise ValueError("Either recipe_id or custom_meal_name must be provided.")
        return self


class MealPlanEntryUpdate(BaseModel):
    """Payload to edit or move an existing meal plan entry."""

    date: dt_date | None = None
    meal_slot: str | None = Field(default=None, min_length=1, max_length=30)
    column_id: int | None = None
    recipe_id: int | None = None
    custom_meal_name: str | None = Field(default=None, max_length=200)
    servings_override: int | None = Field(default=None, ge=1)
    leftover_flag: bool | None = None


class MealPlanEntryRead(BaseModel):
    """Meal plan entry returned by the API with resolved recipe summary."""

    id: int
    date: dt_date
    meal_slot: str
    column_id: int
    recipe_id: int | None
    custom_meal_name: str | None
    servings_override: int | None
    leftover_flag: bool
    recipe_title: str | None = None
    has_ingredients: bool = False

    model_config = ConfigDict(from_attributes=True)
