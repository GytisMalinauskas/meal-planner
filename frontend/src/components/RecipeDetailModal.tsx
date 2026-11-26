import type { Recipe } from "../types/recipe";

interface RecipeDetailModalProps {
  recipe: Recipe;
  onClose: () => void;
  onEdit: (recipe: Recipe) => void;
  onDelete: (id: number) => Promise<void>;
}

export default function RecipeDetailModal({
  recipe,
  onClose,
  onEdit,
  onDelete,
}: RecipeDetailModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-hunter_green-100/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-vanilla_cream-400 pb-3">
          <div>
            <h2 className="text-xl font-bold text-hunter_green-200">{recipe.title}</h2>
            <p className="mt-1 text-xs text-hunter_green-400">
              {recipe.base_servings} servings
              {recipe.prep_minutes ? ` • ${recipe.prep_minutes} min` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-hunter_green-300 hover:bg-vanilla_cream"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {recipe.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {recipe.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-yellow_green-800 px-2.5 py-0.5 text-xs font-medium text-yellow_green-100"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
              Ingredients
            </h3>
            {recipe.ingredients.length === 0 ? (
              <p className="mt-1 text-sm italic text-hunter_green-400">
                No ingredients listed (will be flagged if added to shopping list).
              </p>
            ) : (
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm text-hunter_green-100">
                {recipe.ingredients.map((ing) => (
                  <li key={ing.id}>
                    {ing.quantity != null ? `${ing.quantity} ` : ""}
                    {ing.unit ? `${ing.unit} ` : ""}
                    {ing.name}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {recipe.instructions && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                Instructions
              </h3>
              <p className="mt-1 whitespace-pre-line text-sm text-hunter_green-100">
                {recipe.instructions}
              </p>
            </div>
          )}

          {recipe.source_url && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
                Source
              </h3>
              <a
                href={recipe.source_url}
                target="_blank"
                rel="noreferrer"
                className="mt-1 block truncate text-sm text-sage_green-300 underline"
              >
                {recipe.source_url}
              </a>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-between border-t border-vanilla_cream-400 pt-4">
          <button
            type="button"
            onClick={() => onDelete(recipe.id)}
            className="rounded-lg bg-blushed_brick px-3 py-2 text-xs font-semibold text-vanilla_cream-900 hover:bg-blushed_brick-400"
          >
            Delete
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-vanilla_cream-400 px-4 py-2 text-sm font-medium text-hunter_green-300 hover:bg-vanilla_cream"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onEdit(recipe)}
              className="rounded-lg bg-hunter_green px-4 py-2 text-sm font-semibold text-vanilla_cream-900 hover:bg-hunter_green-400"
            >
              Edit Recipe
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
