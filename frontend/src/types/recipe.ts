export interface Ingredient {
  id: number;
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface IngredientInput {
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface Recipe {
  id: number;
  title: string;
  base_servings: number;
  prep_minutes: number | null;
  tags: string[];
  instructions: string | null;
  source_url: string | null;
  ingredients: Ingredient[];
}

export interface RecipePayload {
  title: string;
  base_servings: number;
  prep_minutes: number | null;
  tags: string[];
  instructions: string | null;
  source_url: string | null;
  ingredients: IngredientInput[];
}

export interface RecipeBulkPayload {
  titles: string[];
  tags: string[];
  base_servings: number;
}

export const PRESET_TAGS = [
  "breakfast",
  "lunch",
  "dinner",
  "dessert",
  "soup",
  "sweet",
  "savory",
  "chicken",
  "beef",
  "pork",
  "fish",
] as const;

export const COMMON_UNITS = ["g", "kg", "mg", "ml", "l", "pcs", "tbsp", "tsp", "cup"] as const;
