import { useState } from "react";
import {
  MEAL_SLOTS,
  type MealPlanEntry,
  type MealPlanEntryPayload,
  type PlannerColumn,
} from "../types/mealPlan";
import type { Recipe } from "../types/recipe";

interface MealEntryModalProps {
  initialDate: string;
  initialColumnId: number;
  existing?: MealPlanEntry | null;
  columns: PlannerColumn[];
  recipes: Recipe[];
  onClose: () => void;
  onSave: (payload: MealPlanEntryPayload, existingId?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export default function MealEntryModal({
  initialDate,
  initialColumnId,
  existing,
  columns,
  recipes,
  onClose,
  onSave,
  onDelete,
}: MealEntryModalProps) {
  const [date, setDate] = useState(existing?.date ?? initialDate);
  const [columnId, setColumnId] = useState(existing?.column_id ?? initialColumnId);
  const [mealSlot, setMealSlot] = useState(existing?.meal_slot ?? "dinner");
  const [recipeId, setRecipeId] = useState<string>(
    existing?.recipe_id != null ? String(existing.recipe_id) : ""
  );
  const [customMealName, setCustomMealName] = useState(existing?.custom_meal_name ?? "");
  const [servingsOverride, setServingsOverride] = useState(
    existing?.servings_override != null ? String(existing.servings_override) : ""
  );
  const [leftoverFlag, setLeftoverFlag] = useState(existing?.leftover_flag ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedColumn = columns.find((c) => c.id === columnId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRecipeId = recipeId ? Number(recipeId) : null;
    if (!parsedRecipeId && !customMealName.trim()) {
      setError("Pick a recipe or enter a custom meal name.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          date,
          meal_slot: mealSlot,
          column_id: columnId,
          recipe_id: parsedRecipeId,
          custom_meal_name: customMealName.trim() || null,
          servings_override: servingsOverride.trim()
            ? Math.max(1, Number(servingsOverride) || 1)
            : null,
          leftover_flag: leftoverFlag,
        },
        existing?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save meal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-hunter_green-100/50 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-vanilla_cream-400 pb-3">
          <h2 className="text-lg font-bold text-hunter_green-200">
            {existing ? "Edit Planned Meal" : "Plan a Meal"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-hunter_green-300 hover:bg-vanilla_cream"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg bg-blushed_brick-900 px-3 py-2 text-sm text-blushed_brick-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                Column
              </label>
              <select
                value={columnId}
                onChange={(e) => setColumnId(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.default_servings})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                Meal Slot
              </label>
              <select
                value={mealSlot}
                onChange={(e) => setMealSlot(e.target.value)}
                className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm capitalize focus:border-hunter_green focus:outline-none"
              >
                {MEAL_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                Servings Override
              </label>
              <input
                type="number"
                min={1}
                value={servingsOverride}
                onChange={(e) => setServingsOverride(e.target.value)}
                placeholder={`Default (${selectedColumn?.default_servings ?? 1})`}
                className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
              Choose Recipe (optional)
            </label>
            <select
              value={recipeId}
              onChange={(e) => setRecipeId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
            >
              <option value="">-- None (use custom meal name) --</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
              Custom Meal / Note {recipeId ? "(optional)" : "*"}
            </label>
            <input
              type="text"
              value={customMealName}
              onChange={(e) => setCustomMealName(e.target.value)}
              placeholder="e.g., Eating out, Leftover soup..."
              className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-hunter_green-200">
            <input
              type="checkbox"
              checked={leftoverFlag}
              onChange={(e) => setLeftoverFlag(e.target.checked)}
              className="h-4 w-4 accent-hunter_green"
            />
            Includes / uses leftovers
          </label>

          <div className="flex items-center justify-between border-t border-vanilla_cream-400 pt-4">
            {existing && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(existing.id);
                  onClose();
                }}
                className="rounded-lg bg-blushed_brick px-3 py-2 text-xs font-semibold text-vanilla_cream-900 hover:bg-blushed_brick-400"
              >
                Remove
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-vanilla_cream-400 px-4 py-2 text-sm font-medium text-hunter_green-300 hover:bg-vanilla_cream"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-hunter_green px-4 py-2 text-sm font-semibold text-vanilla_cream-900 hover:bg-hunter_green-400 disabled:opacity-50"
              >
                {saving ? "Saving..." : existing ? "Save" : "Add Meal"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
