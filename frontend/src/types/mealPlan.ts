export interface PlannerColumn {
  id: number;
  name: string;
  default_servings: number;
  sort_order: number;
}

export interface PlannerColumnPayload {
  name: string;
  default_servings: number;
  sort_order?: number;
}

export interface MealPlanEntry {
  id: number;
  date: string; // YYYY-MM-DD
  meal_slot: string;
  column_id: number;
  recipe_id: number | null;
  custom_meal_name: string | null;
  servings_override: number | null;
  leftover_flag: boolean;
  recipe_title: string | null;
  has_ingredients: boolean;
}

export interface MealPlanEntryPayload {
  date: string;
  meal_slot: string;
  column_id: number;
  recipe_id: number | null;
  custom_meal_name: string | null;
  servings_override: number | null;
  leftover_flag: boolean;
}

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
