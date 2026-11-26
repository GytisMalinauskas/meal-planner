from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.recipe import Recipe, RecipeIngredient
from app.schemas.recipe import IngredientCreate, RecipeBulkCreate, RecipeCreate, RecipeUpdate


def _normalize_tags(tags: list[str]) -> list[str]:
    """Strip, lowercase, and deduplicate tags while preserving order."""
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in tags:
        tag = raw.strip().lower()
        if tag and tag not in seen:
            seen.add(tag)
            cleaned.append(tag)
    return cleaned


def _build_ingredients(items: list[IngredientCreate]) -> list[RecipeIngredient]:
    return [
        RecipeIngredient(
            name=item.name.strip(),
            quantity=item.quantity,
            unit=item.unit.strip() if item.unit else None,
        )
        for item in items
    ]


def list_recipes(
    db: Session, search: str | None = None, tag: str | None = None
) -> list[Recipe]:
    """Return all recipes, optionally filtered by title search or tag."""
    stmt = select(Recipe).options(selectinload(Recipe.ingredients)).order_by(Recipe.id.desc())
    if search:
        stmt = stmt.where(Recipe.title.ilike(f"%{search.strip()}%"))
    recipes = list(db.scalars(stmt).all())
    if tag:
        target = tag.strip().lower()
        recipes = [r for r in recipes if target in (r.tags or [])]
    return recipes


def get_recipe(db: Session, recipe_id: int) -> Recipe | None:
    """Fetch a single recipe with its ingredients by ID."""
    stmt = (
        select(Recipe)
        .options(selectinload(Recipe.ingredients))
        .where(Recipe.id == recipe_id)
    )
    return db.scalar(stmt)


def create_recipe(db: Session, payload: RecipeCreate) -> Recipe:
    """Create a new recipe with optional ingredients."""
    recipe = Recipe(
        title=payload.title.strip(),
        base_servings=payload.base_servings,
        prep_minutes=payload.prep_minutes,
        tags=_normalize_tags(payload.tags),
        instructions=payload.instructions,
        source_url=payload.source_url,
        ingredients=_build_ingredients(payload.ingredients),
    )
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return recipe


def bulk_create_recipes(db: Session, payload: RecipeBulkCreate) -> list[Recipe]:
    """Create multiple recipes at once from a list of titles."""
    shared_tags = _normalize_tags(payload.tags)
    created: list[Recipe] = []
    for raw_title in payload.titles:
        title = raw_title.strip()
        if not title:
            continue
        recipe = Recipe(
            title=title,
            base_servings=payload.base_servings,
            tags=list(shared_tags),
        )
        db.add(recipe)
        created.append(recipe)

    db.commit()
    for recipe in created:
        db.refresh(recipe)
    return created


def update_recipe(db: Session, recipe: Recipe, payload: RecipeUpdate) -> Recipe:
    """Update an existing recipe; replaces ingredients if a new list is provided."""
    data = payload.model_dump(exclude_unset=True)
    ingredients_data = data.pop("ingredients", None)

    if "title" in data and data["title"] is not None:
        data["title"] = data["title"].strip()
    if "tags" in data and data["tags"] is not None:
        data["tags"] = _normalize_tags(data["tags"])

    for field, value in data.items():
        setattr(recipe, field, value)

    if ingredients_data is not None:
        recipe.ingredients = _build_ingredients(payload.ingredients or [])

    db.commit()
    db.refresh(recipe)
    return recipe


def delete_recipe(db: Session, recipe: Recipe) -> None:
    """Delete a recipe and its ingredients."""
    db.delete(recipe)
    db.commit()
