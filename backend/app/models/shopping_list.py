from datetime import date as dt_date

from sqlalchemy import Boolean, Date, Float, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class ShoppingListItem(Base):
    """Persisted shopping list item for a given week."""

    __tablename__ = "shopping_list_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    week_start: Mapped[dt_date] = mapped_column(Date, nullable=False, index=True)
    ingredient_name: Mapped[str] = mapped_column(String(150), nullable=False)
    total_quantity: Mapped[float | None] = mapped_column(Float, nullable=True)
    unit: Mapped[str | None] = mapped_column(String(50), nullable=True)
    checked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_manual: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_past_days: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class ShoppingListWeek(Base):
    """Stores metadata (like skipped meals missing ingredients) for a generated week."""

    __tablename__ = "shopping_list_weeks"

    week_start: Mapped[dt_date] = mapped_column(Date, primary_key=True)
    skipped_meals: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
