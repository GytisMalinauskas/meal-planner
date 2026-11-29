from datetime import date as dt_date
from typing import Literal

from pydantic import BaseModel, Field


class AiPlanGenerateRequest(BaseModel):
    """Preferences, filters, and date range for AI weekly meal plan generation."""

    start_date: dt_date
    end_date: dt_date
    prompt: str = Field(default="", max_length=1000)
    budget: Literal["budget", "moderate", "flexible"] = "moderate"
    eating_style: Literal["extra_healthy", "balanced", "flexible"] = "balanced"
    leftovers_mode: Literal["use_leftovers", "cook_fresh", "auto"] = "auto"
    fridge_ingredients: list[str] = Field(default_factory=list)
    meal_slots: list[str] = Field(default_factory=lambda: ["breakfast", "lunch", "dinner"])
    only_empty_slots: bool = True
    default_slot_mode: Literal["together", "separate", "unset"] = "separate"


class AiPlanSuggestionItem(BaseModel):
    """Single AI-suggested meal slot ready for user preview and optional application."""

    date: dt_date
    meal_slot: str
    column_id: int
    column_name: str
    recipe_id: int | None = None
    custom_meal_name: str | None = None
    title: str
    leftover_flag: bool = False
    reason: str = ""


class AiPlanGenerateResponse(BaseModel):
    """Preview response containing suggested meals and a brief planning summary."""

    suggestions: list[AiPlanSuggestionItem]
    summary: str = ""
