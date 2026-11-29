export type BudgetPreference = "budget" | "moderate" | "flexible";
export type EatingStyle = "extra_healthy" | "balanced" | "flexible";
export type LeftoversMode = "use_leftovers" | "cook_fresh" | "auto";

export interface AiPlanGenerateRequest {
  start_date: string;
  end_date: string;
  prompt: string;
  budget: BudgetPreference;
  eating_style: EatingStyle;
  leftovers_mode: LeftoversMode;
  fridge_ingredients: string[];
  meal_slots: string[];
  only_empty_slots: boolean;
  default_slot_mode: "together" | "separate" | "unset";
}

export interface AiPlanSuggestionItem {
  date: string;
  meal_slot: string;
  column_id: number;
  column_name: string;
  recipe_id: number | null;
  custom_meal_name: string | null;
  title: string;
  leftover_flag: boolean;
  reason: string;
}

export interface AiPlanGenerateResponse {
  suggestions: AiPlanSuggestionItem[];
  summary: string;
}
