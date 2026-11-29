"""Seed sample recipes and weekly meal plan entries for local testing."""

from datetime import date, timedelta

from sqlalchemy import func, select

import app.models  # noqa: F401
from app.database import Base, SessionLocal, engine
from app.models.meal_plan import MealPlanEntry
from app.models.recipe import Recipe, RecipeIngredient
from app.services.meal_plans import ensure_default_columns, list_columns


def _current_monday() -> date:
    today = date.today()
    return today - timedelta(days=today.weekday())


def seed_database() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_default_columns(db)
        existing_recipes = db.scalar(select(func.count(Recipe.id))) or 0
        if existing_recipes > 0:
            print(f"Database already has {existing_recipes} recipes; skipping seed.")
            return

        sample_recipes = [
            Recipe(
                title="Chicken Noodle Soup",
                base_servings=4,
                prep_minutes=40,
                tags=["dinner", "soup", "chicken", "savory"],
                instructions="Simmer chicken, carrots, celery, and noodles in broth.",
                ingredients=[
                    RecipeIngredient(name="Chicken breast", quantity=500, unit="g"),
                    RecipeIngredient(name="Carrots", quantity=200, unit="g"),
                    RecipeIngredient(name="Egg noodles", quantity=150, unit="g"),
                ],
            ),
            Recipe(
                title="Sweet Berry Oatmeal",
                base_servings=2,
                prep_minutes=10,
                tags=["breakfast", "sweet"],
                instructions="Cook oats with milk and top with berries and honey.",
                ingredients=[
                    RecipeIngredient(name="Rolled oats", quantity=120, unit="g"),
                    RecipeIngredient(name="Milk", quantity=400, unit="ml"),
                    RecipeIngredient(name="Mixed berries", quantity=100, unit="g"),
                ],
            ),
            Recipe(
                title="Savory Egg & Avocado Toast",
                base_servings=1,
                prep_minutes=10,
                tags=["breakfast", "savory"],
                ingredients=[
                    RecipeIngredient(name="Sourdough bread", quantity=2, unit="pcs"),
                    RecipeIngredient(name="Eggs", quantity=2, unit="pcs"),
                    RecipeIngredient(name="Avocado", quantity=1, unit="pcs"),
                ],
            ),
            Recipe(
                title="Beef Stir-Fry",
                base_servings=2,
                prep_minutes=25,
                tags=["dinner", "beef", "savory"],
                ingredients=[
                    RecipeIngredient(name="Beef strips", quantity=350, unit="g"),
                    RecipeIngredient(name="Bell pepper", quantity=2, unit="pcs"),
                    RecipeIngredient(name="Soy sauce", quantity=2, unit="tbsp"),
                    RecipeIngredient(name="Rice", quantity=200, unit="g"),
                ],
            ),
            Recipe(
                title="Baked Salmon & Broccoli",
                base_servings=2,
                prep_minutes=25,
                tags=["dinner", "fish", "savory"],
                ingredients=[
                    RecipeIngredient(name="Salmon fillet", quantity=300, unit="g"),
                    RecipeIngredient(name="Broccoli", quantity=250, unit="g"),
                ],
            ),
            Recipe(
                title="Tomato Basil Soup",
                base_servings=4,
                prep_minutes=30,
                tags=["lunch", "soup", "savory"],
                ingredients=[
                    RecipeIngredient(name="Crushed tomatoes", quantity=800, unit="g"),
                    RecipeIngredient(name="Onion", quantity=1, unit="pcs"),
                ],
            ),
            Recipe(
                title="Chocolate Chia Pudding",
                base_servings=2,
                prep_minutes=10,
                tags=["dessert", "sweet"],
                ingredients=[
                    RecipeIngredient(name="Chia seeds", quantity=60, unit="g"),
                    RecipeIngredient(name="Cocoa powder", quantity=2, unit="tbsp"),
                ],
            ),
            Recipe(
                title="Quick Greek Salad",
                base_servings=2,
                prep_minutes=10,
                tags=["lunch", "savory"],
            ),
        ]

        db.add_all(sample_recipes)
        db.commit()
        for r in sample_recipes:
            db.refresh(r)

        cols = list_columns(db)
        col_together, col_p1, col_p2 = cols[0].id, cols[1].id, cols[2].id
        monday = _current_monday()

        sample_entries = [
            # Monday (Separate): full day with breakfast, lunch, dinner, and dessert
            MealPlanEntry(date=monday, meal_slot="breakfast", column_id=col_p1, recipe_id=sample_recipes[1].id),
            MealPlanEntry(date=monday, meal_slot="lunch", column_id=col_p1, recipe_id=sample_recipes[5].id),
            MealPlanEntry(date=monday, meal_slot="dinner", column_id=col_p1, recipe_id=sample_recipes[3].id),
            MealPlanEntry(date=monday, meal_slot="dessert", column_id=col_p1, recipe_id=sample_recipes[6].id),
            MealPlanEntry(date=monday, meal_slot="breakfast", column_id=col_p2, recipe_id=sample_recipes[2].id),
            MealPlanEntry(date=monday, meal_slot="lunch", column_id=col_p2, recipe_id=sample_recipes[7].id),
            MealPlanEntry(date=monday, meal_slot="dinner", column_id=col_p2, recipe_id=sample_recipes[4].id),
            # Tuesday (Together): full day including dessert
            MealPlanEntry(date=monday + timedelta(days=1), meal_slot="breakfast", column_id=col_together, recipe_id=sample_recipes[1].id),
            MealPlanEntry(date=monday + timedelta(days=1), meal_slot="lunch", column_id=col_together, recipe_id=sample_recipes[5].id),
            MealPlanEntry(date=monday + timedelta(days=1), meal_slot="dinner", column_id=col_together, recipe_id=sample_recipes[0].id, leftover_flag=True),
            MealPlanEntry(date=monday + timedelta(days=1), meal_slot="dessert", column_id=col_together, recipe_id=sample_recipes[6].id),
            # Wednesday (Together): dinner
            MealPlanEntry(date=monday + timedelta(days=2), meal_slot="dinner", column_id=col_together, recipe_id=sample_recipes[3].id),
            # Thursday (Separate): lunch & snack
            MealPlanEntry(date=monday + timedelta(days=3), meal_slot="lunch", column_id=col_p1, custom_meal_name="Eating out with coworkers"),
            MealPlanEntry(date=monday + timedelta(days=3), meal_slot="snack", column_id=col_p2, custom_meal_name="Greek yogurt & fruit"),
            # Friday (Together): dinner & dessert
            MealPlanEntry(date=monday + timedelta(days=4), meal_slot="dinner", column_id=col_together, recipe_id=sample_recipes[4].id),
            MealPlanEntry(date=monday + timedelta(days=4), meal_slot="dessert", column_id=col_together, recipe_id=sample_recipes[6].id),
        ]
        db.add_all(sample_entries)
        db.commit()
        print(f"Seeded {len(sample_recipes)} recipes and {len(sample_entries)} meal plan entries.")


if __name__ == "__main__":
    seed_database()
