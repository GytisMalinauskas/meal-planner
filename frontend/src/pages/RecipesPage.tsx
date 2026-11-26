import { useCallback, useEffect, useMemo, useState } from "react";
import {
  bulkCreateRecipes,
  createRecipe,
  deleteRecipe,
  fetchRecipes,
  updateRecipe,
} from "../api/recipes";
import BulkAddModal from "../components/BulkAddModal";
import RecipeDetailModal from "../components/RecipeDetailModal";
import RecipeFormModal from "../components/RecipeFormModal";
import type { Recipe, RecipeBulkPayload, RecipePayload } from "../types/recipe";

export default function RecipesPage() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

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

  const handleSaveRecipe = async (payload: RecipePayload, existingId?: number) => {
    if (existingId != null) {
      await updateRecipe(existingId, payload);
    } else {
      await createRecipe(payload);
    }
    await loadRecipes();
  };

  const handleBulkSave = async (payload: RecipeBulkPayload) => {
    await bulkCreateRecipes(payload);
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
        <div>
          <h2 className="text-2xl font-bold text-hunter_green-200">Recipes</h2>
          <p className="text-sm text-hunter_green-400">
            Save full recipes or quick titles—ingredients and details are optional.
          </p>
        </div>
        <div className="flex gap-2">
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
          {recipes.map((recipe) => (
            <div
              key={recipe.id}
              onClick={() => setViewingRecipe(recipe)}
              className="flex cursor-pointer flex-col justify-between rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-4 shadow-sm transition hover:border-sage_green hover:shadow"
            >
              <div>
                <h3 className="text-base font-bold text-hunter_green-200">{recipe.title}</h3>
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
            </div>
          ))}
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
    </div>
  );
}
