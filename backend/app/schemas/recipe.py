from pydantic import BaseModel, ConfigDict, Field


class IngredientBase(BaseModel):
    """Shared fields for a recipe ingredient."""

    name: str = Field(..., min_length=1, max_length=150)
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=50)


class IngredientCreate(IngredientBase):
    pass


class IngredientRead(IngredientBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class RecipeBase(BaseModel):
    """Shared fields for creating or updating a recipe."""

    title: str = Field(..., min_length=1, max_length=200)
    base_servings: int = Field(default=2, ge=1)
    prep_minutes: int | None = Field(default=None, ge=1)
    tags: list[str] = Field(default_factory=list)
    instructions: str | None = None
    source_url: str | None = Field(default=None, max_length=500)


class RecipeCreate(RecipeBase):
    """Payload to create one recipe (ingredients are optional)."""

    ingredients: list[IngredientCreate] = Field(default_factory=list)


class RecipeUpdate(BaseModel):
    """Payload to partially or fully update a recipe."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    base_servings: int | None = Field(default=None, ge=1)
    prep_minutes: int | None = Field(default=None, ge=1)
    tags: list[str] | None = None
    instructions: str | None = None
    source_url: str | None = Field(default=None, max_length=500)
    ingredients: list[IngredientCreate] | None = None


class RecipeBulkCreate(BaseModel):
    """Payload to quickly add multiple recipes by title (and optional shared tags)."""

    titles: list[str] = Field(..., min_length=1)
    tags: list[str] = Field(default_factory=list)
    base_servings: int = Field(default=2, ge=1)


class RecipeBulkDelete(BaseModel):
    """Payload to delete multiple recipes by ID."""

    ids: list[int] = Field(..., min_length=1)


class RecipeBulkTag(BaseModel):
    """Payload to add tags to multiple recipes at once."""

    ids: list[int] = Field(..., min_length=1)
    tags: list[str] = Field(..., min_length=1)


class RecipeRead(RecipeBase):
    """Recipe returned by the API, including its database ID and ingredients."""

    id: int
    ingredients: list[IngredientRead] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
