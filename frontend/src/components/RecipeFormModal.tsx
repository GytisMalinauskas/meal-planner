import { useState } from "react";
import {
  COMMON_UNITS,
  type IngredientInput,
  type Recipe,
  type RecipeBulkPayload,
  type RecipePayload,
} from "../types/recipe";
import TagSelector from "./TagSelector";

interface RecipeFormModalProps {
  initial?: Recipe | null;
  onClose: () => void;
  onSave: (payload: RecipePayload, existingId?: number) => Promise<void>;
  onBulkSave?: (payload: RecipeBulkPayload) => Promise<void>;
}

interface IngredientRow {
  name: string;
  quantity: string;
  unit: string;
}

export default function RecipeFormModal({
  initial,
  onClose,
  onSave,
  onBulkSave,
}: RecipeFormModalProps) {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [rawBulkTitles, setRawBulkTitles] = useState("");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [baseServings, setBaseServings] = useState(String(initial?.base_servings ?? 2));
  const [prepMinutes, setPrepMinutes] = useState(
    initial?.prep_minutes != null ? String(initial.prep_minutes) : ""
  );
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [sourceUrl, setSourceUrl] = useState(initial?.source_url ?? "");
  const [ingredients, setIngredients] = useState<IngredientRow[]>(
    initial?.ingredients.map((ing) => ({
      name: ing.name,
      quantity: ing.quantity != null ? String(ing.quantity) : "",
      unit: ing.unit ?? "g",
    })) ?? []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addIngredientRow = () => {
    setIngredients([...ingredients, { name: "", quantity: "", unit: "g" }]);
  };

  const updateRow = (index: number, field: keyof IngredientRow, value: string) => {
    setIngredients(
      ingredients.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const removeRow = (index: number) => {
    setIngredients(ingredients.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedServings = Math.max(1, Number(baseServings) || 2);

    if (!initial && mode === "bulk" && onBulkSave) {
      const titles = rawBulkTitles
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (titles.length === 0) {
        setError("Enter at least one recipe title (one per line).");
        return;
      }
      setSaving(true);
      setError(null);
      try {
        await onBulkSave({ titles, tags, base_servings: parsedServings });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to bulk-add recipes.");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!title.trim()) {
      setError("Recipe title is required.");
      return;
    }

    const parsedIngredients: IngredientInput[] = ingredients
      .filter((row) => row.name.trim())
      .map((row) => {
        const qty = Number(row.quantity);
        return {
          name: row.name.trim(),
          quantity: row.quantity.trim() && !Number.isNaN(qty) && qty > 0 ? qty : null,
          unit: row.unit.trim() || null,
        };
      });

    const parsedMinutes = prepMinutes.trim() ? Math.max(1, Number(prepMinutes)) : null;

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          title: title.trim(),
          base_servings: parsedServings,
          prep_minutes: parsedMinutes && !Number.isNaN(parsedMinutes) ? parsedMinutes : null,
          tags,
          instructions: instructions.trim() || null,
          source_url: sourceUrl.trim() || null,
          ingredients: parsedIngredients,
        },
        initial?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save recipe.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-hunter_green-100/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-vanilla_cream-400 pb-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-hunter_green-200">
              {initial ? "Edit Recipe" : "New Recipe"}
            </h2>
            {!initial && onBulkSave && (
              <div className="inline-flex overflow-hidden rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900">
                <button
                  type="button"
                  onClick={() => {
                    setMode("single");
                    setError(null);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold transition ${
                    mode === "single"
                      ? "bg-hunter_green text-vanilla_cream-900"
                      : "text-hunter_green-300 hover:bg-vanilla_cream"
                  }`}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("bulk");
                    setError(null);
                  }}
                  className={`border-l border-vanilla_cream-400 px-2.5 py-1 text-xs font-semibold transition ${
                    mode === "bulk"
                      ? "bg-hunter_green text-vanilla_cream-900"
                      : "text-hunter_green-300 hover:bg-vanilla_cream"
                  }`}
                >
                  Bulk Add
                </button>
              </div>
            )}
          </div>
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

          {!initial && mode === "bulk" ? (
            <>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                  Recipe Titles (one per line)
                </label>
                <textarea
                  rows={6}
                  value={rawBulkTitles}
                  onChange={(e) => setRawBulkTitles(e.target.value)}
                  placeholder={"Chicken Soup\nSweet Pancakes\nBeef Stir-Fry"}
                  className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                  Default Servings
                </label>
                <input
                  type="number"
                  min={1}
                  value={baseServings}
                  onChange={(e) => setBaseServings(e.target.value)}
                  className="mt-1 w-32 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                />
              </div>

              <TagSelector selected={tags} onChange={setTags} />
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Chicken Noodle Soup"
                  className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                    Base Servings
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={baseServings}
                    onChange={(e) => setBaseServings(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                    Minutes to Make (optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={prepMinutes}
                    onChange={(e) => setPrepMinutes(e.target.value)}
                    placeholder="e.g., 30"
                    className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                  />
                </div>
              </div>

              <TagSelector selected={tags} onChange={setTags} />

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                    Ingredients (optional)
                  </label>
                  <button
                    type="button"
                    onClick={addIngredientRow}
                    className="rounded-md bg-sage_green px-2.5 py-1 text-xs font-medium text-vanilla_cream-900 hover:bg-sage_green-400"
                  >
                    + Add Ingredient
                  </button>
                </div>

                {ingredients.length === 0 ? (
                  <p className="mt-2 text-xs text-hunter_green-400">
                    No ingredients added yet. You can add them now or later.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {ingredients.map((row, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => updateRow(idx, "name", e.target.value)}
                          placeholder="Ingredient name"
                          className="min-w-[160px] flex-1 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
                        />
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.quantity}
                          onChange={(e) => updateRow(idx, "quantity", e.target.value)}
                          placeholder="Amount"
                          className="w-24 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
                        />
                        <select
                          value={row.unit}
                          onChange={(e) => updateRow(idx, "unit", e.target.value)}
                          className="w-24 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
                        >
                          {COMMON_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                          <option value="">(none)</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="rounded-md px-2 py-1 text-xs font-medium text-blushed_brick hover:bg-blushed_brick-900"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                  Instructions (optional)
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Cooking steps or notes..."
                  className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                  Source URL (optional)
                </label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 border-t border-vanilla_cream-400 pt-4">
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
              {saving
                ? "Saving..."
                : initial
                  ? "Save Changes"
                  : mode === "bulk"
                    ? "Add All"
                    : "Create Recipe"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
