import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  bulkCreateRecipes,
  bulkDeleteRecipes,
  bulkTagRecipes,
  createRecipe,
  deleteRecipe,
  fetchRecipes,
  updateRecipe,
} from "../api/recipes";
import RecipeDetailModal from "../components/RecipeDetailModal";
import RecipeFormModal from "../components/RecipeFormModal";
import Toast from "../components/Toast";
import type { Recipe, RecipeBulkPayload, RecipePayload } from "../types/recipe";
import { getTagBadgeClass } from "../utils/tagColors";

interface RecipesPageProps {
  menuButton?: ReactNode;
}

export default function RecipesPage({ menuButton }: RecipesPageProps) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [allKnownTags, setAllKnownTags] = useState<string[]>([]);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null);

  const loadRecipes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRecipes(search, activeTags);
      setRecipes(data);
      const visibleIds = new Set(data.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => visibleIds.has(id)));
      setAllKnownTags((prev) => {
        const tagSet = new Set(activeTags.length === 0 && !search.trim() ? [] : prev);
        data.forEach((r) => r.tags.forEach((t) => tagSet.add(t)));
        activeTags.forEach((t) => tagSet.add(t));
        return Array.from(tagSet).sort();
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recipes.");
    } finally {
      setLoading(false);
    }
  }, [search, activeTags]);

  useEffect(() => {
    void loadRecipes();
  }, [loadRecipes]);

  const availableTags = useMemo(() => allKnownTags, [allKnownTags]);

  const toggleFilterTag = (tag: string) => {
    setActiveTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const result = await bulkDeleteRecipes(selectedIds);
      setSelectedIds([]);
      setNotice(`Deleted ${result.deleted} ${result.deleted === 1 ? "recipe" : "recipes"}`);
      await loadRecipes();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || !bulkTagInput.trim()) return;
    const tags = bulkTagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length === 0) return;

    setBulkBusy(true);
    try {
      const updated = await bulkTagRecipes(selectedIds, tags);
      setSelectedIds([]);
      setBulkTagInput("");
      setNotice(`Added tags to ${updated.length} ${updated.length === 1 ? "recipe" : "recipes"}`);
      await loadRecipes();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSaveRecipe = async (payload: RecipePayload, existingId?: number) => {
    if (existingId != null) {
      await updateRecipe(existingId, payload);
    } else {
      await createRecipe(payload);
    }
    await loadRecipes();
  };

  const handleBulkSave = async (payload: RecipeBulkPayload) => {
    const created = await bulkCreateRecipes(payload);
    setNotice(`Added ${created.length} ${created.length === 1 ? "recipe" : "recipes"}`);
    await loadRecipes();
  };

  const handleDelete = async (id: number) => {
    await deleteRecipe(id);
    setViewingRecipe(null);
    await loadRecipes();
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-32px)] w-full max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {menuButton}
          <div>
            <h2 className="text-2xl font-bold text-hunter_green-200">Recipes</h2>
            <p className="text-sm text-hunter_green-400">
              Save full recipes or quick titles—ingredients and details are optional.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingRecipe(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-vanilla_cream-400 bg-white px-3.5 py-2 text-xs font-semibold text-hunter_green-200 shadow-sm transition hover:bg-vanilla_cream"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M8 3v10M3 8h10" strokeLinecap="round" />
            </svg>
            New Recipe
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search recipes by title..."
            className="min-w-[200px] flex-1 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
          />

          <label className="flex h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-vanilla_cream-400 bg-white px-3 text-xs font-semibold text-hunter_green-200 shadow-sm transition hover:bg-vanilla_cream">
            <input
              type="checkbox"
              disabled={recipes.length === 0}
              checked={recipes.length > 0 && selectedIds.length === recipes.length}
              onChange={() =>
                setSelectedIds(
                  selectedIds.length === recipes.length ? [] : recipes.map((r) => r.id)
                )
              }
              className="h-4 w-4 accent-hunter_green"
            />
            Select All
          </label>
        </div>

        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTags([])}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                activeTags.length === 0
                  ? "bg-hunter_green text-vanilla_cream-900"
                  : "bg-vanilla_cream text-hunter_green-300 hover:bg-vanilla_cream-400"
              }`}
            >
              All
            </button>
            {availableTags.map((tag) => {
              const isSelectedTag = activeTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleFilterTag(tag)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    isSelectedTag
                      ? "bg-hunter_green text-vanilla_cream-900"
                      : "bg-vanilla_cream text-hunter_green-300 hover:bg-vanilla_cream-400"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-vanilla_cream-400 pt-2.5">
            <form onSubmit={handleBulkTag} className="flex items-center gap-1">
              <input
                type="text"
                value={bulkTagInput}
                onChange={(e) => setBulkTagInput(e.target.value)}
                placeholder="Add tag..."
                className="w-32 rounded-lg border border-vanilla_cream-400 bg-white px-2.5 py-1 text-xs focus:border-hunter_green focus:outline-none"
              />
              <button
                type="submit"
                disabled={bulkBusy || !bulkTagInput.trim()}
                className="rounded-lg bg-sage_green px-3 py-1 text-xs font-semibold text-vanilla_cream-900 transition hover:bg-sage_green-400 disabled:opacity-40"
              >
                Apply Tag
              </button>
            </form>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkDelete()}
              className="rounded-lg bg-blushed_brick px-2.5 py-1 text-xs font-semibold text-vanilla_cream-900 hover:bg-blushed_brick-400 disabled:opacity-40"
            >
              Delete ({selectedIds.length})
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-blushed_brick-900 px-4 py-3 text-sm text-blushed_brick-200">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-hunter_green-400">Loading recipes...</p>
      ) : recipes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-vanilla_cream-400 bg-vanilla_cream-800 p-8 text-center">
          <p className="text-sm font-medium text-hunter_green-300">No recipes found yet.</p>
          <p className="mt-1 text-xs text-hunter_green-400">
            Click <strong>+ Add Recipe</strong> or <strong>+ Bulk Add</strong> to add your first meals.
          </p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {recipes.map((recipe) => {
            const isSelected = selectedIds.includes(recipe.id);
            return (
              <div
                key={recipe.id}
                onClick={() => setViewingRecipe(recipe)}
                className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3 shadow-sm transition hover:shadow ${
                  isSelected
                    ? "border-hunter_green bg-yellow_green-900"
                    : "border-vanilla_cream-400 bg-vanilla_cream-800 hover:border-sage_green"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold leading-snug text-hunter_green-200">
                      {recipe.title}
                    </h3>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectId(recipe.id)}
                      onClick={(e) => e.stopPropagation()}
                      title="Select recipe"
                      className="mt-0.5 h-4 w-4 shrink-0 accent-hunter_green"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-hunter_green-400">
                    {recipe.base_servings} serv
                    {recipe.prep_minutes ? ` · ${recipe.prep_minutes} min` : ""}
                    {recipe.ingredients.length > 0
                      ? ` · ${recipe.ingredients.length} ${
                          recipe.ingredients.length === 1 ? "item" : "items"
                        }`
                      : ""}
                  </p>
                </div>

                <div className="mt-2 flex items-end justify-between gap-2">
                  {recipe.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {recipe.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${getTagBadgeClass(tag)}`}
                        >
                          {tag}
                        </span>
                      ))}
                      {recipe.tags.length > 3 && (
                        <span className="rounded-full bg-vanilla_cream px-1.5 py-0.5 text-[10px] font-medium text-hunter_green-300">
                          +{recipe.tags.length - 3}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingRecipe(recipe);
                      setFormOpen(true);
                    }}
                    title="Edit recipe"
                    aria-label={`Edit ${recipe.title}`}
                    className="shrink-0 rounded p-0.5 text-hunter_green-400 transition hover:bg-vanilla_cream hover:text-hunter_green"
                  >
                    <svg
                      className="h-3.5 w-3.5"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <path
                        d="M11.5 2.5a1.5 1.5 0 0 1 2.12 2.12L5.5 12.74l-3 .76.76-3 8.24-8z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {formOpen && (
        <RecipeFormModal
          initial={editingRecipe}
          onClose={() => setFormOpen(false)}
          onSave={handleSaveRecipe}
          onBulkSave={handleBulkSave}
        />
      )}

      {viewingRecipe && (
        <RecipeDetailModal
          recipe={viewingRecipe}
          onClose={() => setViewingRecipe(null)}
          onEdit={(r) => {
            setViewingRecipe(null);
            setEditingRecipe(r);
            setFormOpen(true);
          }}
          onDelete={handleDelete}
        />
      )}

      {notice && (
        <Toast message={notice} variant="success" onDismiss={() => setNotice(null)} />
      )}
    </div>
  );
}
