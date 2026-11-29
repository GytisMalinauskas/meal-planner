import { useEffect, useMemo, useRef, useState } from "react";
import type { PlannerColumn } from "../types/mealPlan";
import type { Recipe } from "../types/recipe";
import { getTagBadgeClass } from "../utils/tagColors";

export interface QuickTarget {
  date: string;
  column: PlannerColumn;
  slot: string;
}

export type PickerCategory = "breakfast" | "lunch" | "dinner" | "other" | "all";

interface QuickRecipeSidebarProps {
  target: QuickTarget | null;
  recipes: Recipe[];
  onPickRecipe: (recipe: Recipe) => Promise<void>;
  onAddCustom: (customName: string) => Promise<void>;
  onClearTarget: () => void;
  onDragRecipeStart: (recipe: Recipe, category: PickerCategory) => void;
  onDragCustomStart: (label: string, category: PickerCategory) => void;
  onDragEnd: () => void;
}

const CATEGORIES: { id: PickerCategory; label: string }[] = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "other", label: "Other" },
  { id: "all", label: "All" },
];

const DEFAULT_QUICK_LABELS = ["Eating out", "Order / Takeout", "Leftovers"];
const QUICK_LABELS_STORAGE_KEY = "planner_quick_labels";

function loadQuickLabels(): string[] {
  try {
    const raw = window.localStorage.getItem(QUICK_LABELS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed storage
  }
  return DEFAULT_QUICK_LABELS;
}

export default function QuickRecipeSidebar({
  target,
  recipes,
  onPickRecipe,
  onAddCustom,
  onClearTarget,
  onDragRecipeStart,
  onDragCustomStart,
  onDragEnd,
}: QuickRecipeSidebarProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<PickerCategory>("dinner");
  const [customText, setCustomText] = useState("");
  const [quickLabels, setQuickLabels] = useState<string[]>(loadQuickLabels);
  const [busy, setBusy] = useState(false);
  const [saveTooltip, setSaveTooltip] = useState<{ right: number; top: number } | null>(null);
  const tooltipTimerRef = useRef<number | null>(null);

  // Sync sidebar filter when user clicks + Breakfast / + Lunch / + Dinner / + Other in a cell.
  useEffect(() => {
    if (!target) return;
    if (target.slot === "breakfast" || target.slot === "lunch" || target.slot === "dinner") {
      setCategory(target.slot);
    } else {
      setCategory("other");
    }
  }, [target]);

  const saveQuickLabels = (next: string[]) => {
    setQuickLabels(next);
    window.localStorage.setItem(QUICK_LABELS_STORAGE_KEY, JSON.stringify(next));
  };

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (q && !r.title.toLowerCase().includes(q)) return false;
      if (category === "all") return true;
      if (category === "other") {
        const hasMainSlot =
          r.tags.includes("breakfast") ||
          r.tags.includes("lunch") ||
          r.tags.includes("dinner");
        return r.tags.includes("snack") || r.tags.includes("dessert") || !hasMainSlot;
      }
      return r.tags.includes(category);
    });
  }, [recipes, search, category]);

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || !customText.trim()) return;
    setBusy(true);
    try {
      await onAddCustom(customText.trim());
      setCustomText("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="flex max-h-[calc(100vh-260px)] w-full flex-col rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-4 shadow-sm lg:absolute lg:inset-0 lg:max-h-none">
      <div className="border-b border-vanilla_cream-400 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-hunter_green-200">Quick Recipe Picker</h3>
          {target && (
            <button
              type="button"
              onClick={onClearTarget}
              className="text-xs font-medium text-hunter_green-400 hover:text-hunter_green-200"
            >
              Clear
            </button>
          )}
        </div>

        {target ? (
          <p className="mt-1 text-xs text-hunter_green-300">
            Adding <strong className="capitalize">{target.slot}</strong> to{" "}
            <strong>{target.column.name}</strong> ({target.date})
          </p>
        ) : (
          <p className="mt-1 text-xs text-hunter_green-400">
            Drag a recipe or quick label onto any cell, or click{" "}
            <strong>+ Breakfast / Lunch / Dinner / Other</strong>.
          </p>
        )}
      </div>

      {/* Reusable Quick Labels (e.g., Eating out, Order / Takeout) */}
      <div className="mt-3 border-b border-vanilla_cream-400 pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
            Quick Labels
          </span>
          <span
            onMouseEnter={(e) => {
              if (tooltipTimerRef.current !== null) {
                window.clearTimeout(tooltipTimerRef.current);
              }
              const rect = e.currentTarget.getBoundingClientRect();
              tooltipTimerRef.current = window.setTimeout(() => {
                tooltipTimerRef.current = null;
                setSaveTooltip({
                  right: Math.max(8, window.innerWidth - rect.right),
                  top: rect.bottom + 2,
                });
              }, 350);
            }}
            onMouseLeave={() => {
              if (tooltipTimerRef.current !== null) {
                window.clearTimeout(tooltipTimerRef.current);
                tooltipTimerRef.current = null;
              }
              setSaveTooltip(null);
            }}
          >
            <button
              type="button"
              onClick={() => {
                const trimmed = customText.trim();
                if (trimmed && !quickLabels.includes(trimmed)) {
                  saveQuickLabels([...quickLabels, trimmed]);
                }
              }}
              disabled={!customText.trim()}
              className="text-[11px] font-semibold text-hunter_green hover:underline disabled:opacity-40"
            >
              + Save typed
            </button>
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {quickLabels.map((label) => (
            <div
              key={label}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", label);
                e.dataTransfer.effectAllowed = "copy";
                onDragCustomStart(label, category);
              }}
              onDragEnd={onDragEnd}
              className={`inline-flex items-center gap-1 rounded-full border border-vanilla_cream-400 bg-vanilla_cream-900 px-2 py-0.5 text-[11px] font-medium text-hunter_green-200 ${
                target ? "cursor-pointer hover:border-hunter_green" : "cursor-grab"
              }`}
            >
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!target) return;
                  setBusy(true);
                  try {
                    await onAddCustom(label);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {label}
              </button>
              <button
                type="button"
                onClick={() => saveQuickLabels(quickLabels.filter((l) => l !== label))}
                title="Remove label"
                className="text-hunter_green-400 hover:text-blushed_brick"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        {target && (
          <form onSubmit={handleCustomSubmit} className="mt-2 flex gap-1.5">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder={`Custom ${target.slot}...`}
              className="min-w-0 flex-1 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1 text-xs focus:border-hunter_green focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !customText.trim()}
              className="rounded-lg bg-sage_green px-2.5 py-1 text-xs font-semibold text-vanilla_cream-900 hover:bg-sage_green-400 disabled:opacity-40"
            >
              Add
            </button>
          </form>
        )}
      </div>

      <div className="mt-3 space-y-2">
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                category === cat.id
                  ? "bg-hunter_green text-vanilla_cream-900"
                  : "border border-vanilla_cream-400 bg-vanilla_cream-900 text-hunter_green-300 hover:bg-vanilla_cream"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search recipes..."
          className="w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-xs focus:border-hunter_green focus:outline-none"
        />
      </div>

      <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {filteredRecipes.length === 0 ? (
          <p className="py-6 text-center text-xs text-hunter_green-400">
            No matching recipes{category !== "all" ? ` in ${category}` : ""}.
          </p>
        ) : (
          filteredRecipes.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(recipe.id));
                e.dataTransfer.effectAllowed = "copy";
                onDragRecipeStart(recipe, category);
              }}
              onDragEnd={onDragEnd}
              disabled={busy}
              onClick={async () => {
                if (!target) return;
                setBusy(true);
                try {
                  await onPickRecipe(recipe);
                } finally {
                  setBusy(false);
                }
              }}
              className={`block w-full cursor-grab rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-2 text-left transition active:cursor-grabbing ${
                target
                  ? "hover:border-hunter_green hover:bg-yellow_green-900/40"
                  : "hover:border-sage_green"
              }`}
            >
              <div className="text-xs font-semibold text-hunter_green-100">{recipe.title}</div>
              {recipe.tags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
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
              )}
            </button>
          ))
        )}
      </div>

      {saveTooltip && (
        <div
          style={{ right: saveTooltip.right, top: saveTooltip.top }}
          className="pointer-events-none fixed z-50 whitespace-nowrap rounded-md border border-vanilla_cream-400 bg-vanilla_cream-900 px-2 py-0.5 text-[11px] font-semibold text-hunter_green-200 shadow-md"
        >
          Save typed meal as label
        </div>
      )}
    </aside>
  );
}
