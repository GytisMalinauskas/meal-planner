export interface ShoppingListItem {
  id: number;
  week_start: string;
  ingredient_name: string;
  total_quantity: number | null;
  unit: string | null;
  checked: boolean;
  is_manual: boolean;
  has_past_days: boolean;
}

export interface SkippedMealNote {
  date: string;
  meal_slot: string;
  column_name: string;
  meal_name: string;
  reason: string;
}

export interface ShoppingListResponse {
  week_start: string;
  items: ShoppingListItem[];
  skipped_meals: SkippedMealNote[];
}

export interface ManualItemPayload {
  week_start: string;
  ingredient_name: string;
  total_quantity: number | null;
  unit: string | null;
}
