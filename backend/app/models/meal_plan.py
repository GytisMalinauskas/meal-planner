from datetime import date as dt_date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class PlannerColumn(Base):
    """Customizable planner column (e.g., Person 1, Person 2, Together)."""

    __tablename__ = "planner_columns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    default_servings: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_together: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    entries: Mapped[list["MealPlanEntry"]] = relationship(
        back_populates="column",
        cascade="all, delete-orphan",
    )


class SlotPlanMode(Base):
    """Tracks whether a specific (date, meal_slot) is planned as 'together' or 'separate'."""

    __tablename__ = "slot_plan_modes"

    date: Mapped[dt_date] = mapped_column(Date, primary_key=True)
    meal_slot: Mapped[str] = mapped_column(String(30), primary_key=True)
    mode: Mapped[str] = mapped_column(String(20), nullable=False)


class MealPlanEntry(Base):
    """A planned meal for a specific date, slot, and column."""

    __tablename__ = "meal_plan_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    date: Mapped[dt_date] = mapped_column(Date, nullable=False, index=True)
    meal_slot: Mapped[str] = mapped_column(String(30), nullable=False, default="dinner")
    column_id: Mapped[int] = mapped_column(
        ForeignKey("planner_columns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recipe_id: Mapped[int | None] = mapped_column(
        ForeignKey("recipes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    custom_meal_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    servings_override: Mapped[int | None] = mapped_column(Integer, nullable=True)
    leftover_flag: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    column: Mapped[PlannerColumn] = relationship(back_populates="entries")
    recipe = relationship("Recipe")
