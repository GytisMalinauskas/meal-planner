from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.recipe import (
    RecipeBulkCreate,
    RecipeBulkDelete,
    RecipeBulkTag,
    RecipeCreate,
    RecipeRead,
    RecipeUpdate,
)
from app.services import recipes as recipe_service

router = APIRouter(prefix="/api/recipes", tags=["recipes"])


@router.get("", response_model=list[RecipeRead])
def list_recipes(
    search: str | None = Query(default=None, description="Filter by recipe title"),
    tag: str | None = Query(default=None, description="Filter by a single tag"),
    tags: list[str] | None = Query(default=None, description="Filter by multiple tags (AND)"),
    db: Session = Depends(get_db),
) -> list[RecipeRead]:
    """List all recipes with optional title search and tag filter(s)."""
    return recipe_service.list_recipes(db, search=search, tag=tag, tags=tags)


@router.get("/{recipe_id}", response_model=RecipeRead)
def get_recipe(recipe_id: int, db: Session = Depends(get_db)) -> RecipeRead:
    """Get a single recipe by ID."""
    recipe = recipe_service.get_recipe(db, recipe_id)
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return recipe


@router.post("", response_model=RecipeRead, status_code=status.HTTP_201_CREATED)
def create_recipe(payload: RecipeCreate, db: Session = Depends(get_db)) -> RecipeRead:
    """Create a single recipe (ingredients are optional)."""
    return recipe_service.create_recipe(db, payload)


@router.post("/bulk", response_model=list[RecipeRead], status_code=status.HTTP_201_CREATED)
def bulk_create_recipes(
    payload: RecipeBulkCreate, db: Session = Depends(get_db)
) -> list[RecipeRead]:
    """Quickly create multiple recipes from a list of titles."""
    created = recipe_service.bulk_create_recipes(db, payload)
    if not created:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one non-empty recipe title",
        )
    return created


@router.put("/{recipe_id}", response_model=RecipeRead)
def update_recipe(
    recipe_id: int, payload: RecipeUpdate, db: Session = Depends(get_db)
) -> RecipeRead:
    """Update an existing recipe."""
    recipe = recipe_service.get_recipe(db, recipe_id)
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return recipe_service.update_recipe(db, recipe, payload)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(recipe_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a recipe."""
    recipe = recipe_service.get_recipe(db, recipe_id)
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    recipe_service.delete_recipe(db, recipe)


@router.post("/bulk-delete")
def bulk_delete_recipes(
    payload: RecipeBulkDelete, db: Session = Depends(get_db)
) -> dict[str, int]:
    """Delete multiple recipes at once."""
    deleted = recipe_service.bulk_delete_recipes(db, payload.ids)
    return {"deleted": deleted}


@router.post("/bulk-tag", response_model=list[RecipeRead])
def bulk_tag_recipes(
    payload: RecipeBulkTag, db: Session = Depends(get_db)
) -> list[RecipeRead]:
    """Add tags to multiple recipes at once."""
    return recipe_service.bulk_add_tags(db, payload.ids, payload.tags)
