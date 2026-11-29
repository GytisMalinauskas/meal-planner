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
import BulkAddModal from "../components/BulkAddModal";
import RecipeDetailModal from "../components/RecipeDetailModal";
import RecipeFormModal from "../components/RecipeFormModal";
import Toast from "../components/Toast";
import type { Recipe, RecipeBulkPayload, RecipePayload } from "../types/recipe";

interface RecipesPageProps {
  menuButton?: ReactNode;
}

export default function RecipesPage({ menuButton }: RecipesPageProps) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null);

  const loadRecipes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRecipes(search, activeTag ?? undefined);
      setRecipes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recipes.");
    } finally {
      setLoading(false);
    }
  }, [search, activeTag]);

  useEffect(() => {
    void loadRecipes();
  }, [loadRecipes]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    recipes.forEach((r) => r.tags.forEach((t) => tagSet.add(t)));
    if (activeTag) tagSet.add(activeTag);
    return Array.from(tagSet).sort();
  }, [recipes, activeTag]);

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected recipe(s)?`)) return;
    setBulkBusy(true);
    try {
      const result = await bulkDeleteRecipes(selectedIds);
      exitSelectMode();
      setNotice(`Deleted ${result.deleted} ${result.deleted === 1 ? "recipe" : "recipes"}`);
      await loadRecipes();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkTag = async () => {
    if (selectedIds.length === 0) return;
    const input = window.prompt("Enter tag(s) to add (comma-separated, e.g. dinner, quick):");
    if (!input) return;
    const tags = input
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length === 0) return;

    setBulkBusy(true);
    try {
      const updated = await bulkTagRecipes(selectedIds, tags);
      exitSelectMode();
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
    <div className="space-y-6">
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
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            className={`rounded-lg border px-3.5 py-2 text-sm font-semibold ${
              selectMode
                ? "border-hunter_green bg-hunter_green-900 text-hunter_green-200"
                : "border-vanilla_cream-400 bg-vanilla_cream-800 text-hunter_green-300 hover:bg-vanilla_cream"
            }`}
          >
            {selectMode ? "Done Selecting" : "Select Multiple"}
          </button>
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="rounded-lg border border-sage_green bg-vanilla_cream-800 px-3.5 py-2 text-sm font-semibold text-sage_green-300 hover:bg-sage_green-900"
          >
            + Bulk Add
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingRecipe(null);
              setFormOpen(true);
            }}
            className="rounded-lg bg-hunter_green px-4 py-2 text-sm font-semibold text-vanilla_cream-900 hover:bg-hunter_green-400"
          >
            + Add Recipe
          </button>
        </div>
      </div>

      {selectMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sage_green bg-sage_green-900 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-hunter_green-200">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === recipes.length ? [] : recipes.map((r) => r.id)
                )
              }
              className="text-xs font-semibold text-hunter_green underline"
            >
              {selectedIds.length === recipes.length ? "Clear All" : "Select All"}
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={selectedIds.length === 0 || bulkBusy}
              onClick={() => void handleBulkTag()}
              className="rounded-lg bg-sage_green px-3 py-1.5 text-xs font-semibold text-vanilla_cream-900 hover:bg-sage_green-400 disabled:opacity-40"
            >
              + Add Tag
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0 || bulkBusy}
              onClick={() => void handleBulkDelete()}
              className="rounded-lg bg-blushed_brick px-3 py-1.5 text-xs font-semibold text-vanilla_cream-900 hover:bg-blushed_brick-400 disabled:opacity-40"
            >
              Delete Selected
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search recipes by title..."
          className="w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
        />

        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                activeTag === null
                  ? "bg-hunter_green text-vanilla_cream-900"
                  : "bg-vanilla_cream text-hunter_green-300 hover:bg-vanilla_cream-400"
              }`}
            >
              All
            </button>
            {availableTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeTag === tag
                    ? "bg-hunter_green text-vanilla_cream-900"
                    : "bg-vanilla_cream text-hunter_green-300 hover:bg-vanilla_cream-400"
                }`}
              >
                {tag}
              </button>
            ))}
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((recipe) => {
            const isSelected = selectedIds.includes(recipe.id);
            return (
              <div
                key={recipe.id}
                onClick={() =>
                  selectMode ? toggleSelectId(recipe.id) : setViewingRecipe(recipe)
                }
                className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 shadow-sm transition hover:shadow ${
                  isSelected
                    ? "border-hunter_green bg-yellow_green-900"
                    : "border-vanilla_cream-400 bg-vanilla_cream-800 hover:border-sage_green"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-hunter_green-200">
                      {recipe.title}
                    </h3>
                    {selectMode && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectId(recipe.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 h-4 w-4 accent-hunter_green"
                      />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-hunter_green-400">
                    {recipe.base_servings} servings
                    {recipe.prep_minutes ? ` • ${recipe.prep_minutes} min` : ""}
                    {" • "}
                    {recipe.ingredients.length > 0
                      ? `${recipe.ingredients.length} ingredients`
                      : "No ingredients"}
                  </p>

                  {recipe.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {recipe.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-yellow_green-800 px-2 py-0.5 text-[11px] font-medium text-yellow_green-100"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {!selectMode && (
                  <div className="mt-4 flex justify-end gap-2 border-t border-vanilla_cream-400 pt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingRecipe(recipe);
                        setFormOpen(true);
                      }}
                      className="rounded-md px-2.5 py-1 text-xs font-semibold text-hunter_green hover:bg-vanilla_cream"
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {formOpen && (
        <RecipeFormModal
          initial={editingRecipe}
          onClose={() => setFormOpen(false)}
          onSave={handleSaveRecipe}
        />
      )}

      {bulkOpen && (
        <BulkAddModal onClose={() => setBulkOpen(false)} onSave={handleBulkSave} />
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
