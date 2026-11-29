import { useEffect, useState } from "react";
import { generateAiPlan } from "../api/aiPlanner";
import type {
  AiPlanSuggestionItem,
  BudgetPreference,
  EatingStyle,
  LeftoversMode,
} from "../types/aiPlanner";
import { getTagBadgeClass } from "../utils/tagColors";

interface AiPlanModalProps {
  startIso: string;
  endIso: string;
  defaultSlotMode: "together" | "separate" | "unset";
  onClose: () => void;
  onApply: (items: AiPlanSuggestionItem[]) => Promise<void>;
}

const EXAMPLE_PROMPTS = [
  "Quick 20-min weeknight dinners, prioritize fridge ingredients",
  "High-protein healthy week with Sunday leftovers on Monday",
  "Simple budget meals with minimal grocery items",
];

const MEAL_SLOT_OPTIONS = ["breakfast", "lunch", "dinner"] as const;
const AI_PREFS_STORAGE_KEY = "ai_planner_prefs";

interface SavedAiPrefs {
  budget: BudgetPreference;
  eatingStyle: EatingStyle;
  leftoversMode: LeftoversMode;
  mealSlots: string[];
  onlyEmptySlots: boolean;
}

function loadSavedAiPrefs(): SavedAiPrefs {
  const defaults: SavedAiPrefs = {
    budget: "moderate",
    eatingStyle: "balanced",
    leftoversMode: "auto",
    mealSlots: ["breakfast", "lunch", "dinner"],
    onlyEmptySlots: true,
  };
  try {
    const raw = window.localStorage.getItem(AI_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedAiPrefs>;
    return {
      budget:
        parsed.budget === "budget" || parsed.budget === "moderate" || parsed.budget === "flexible"
          ? parsed.budget
          : defaults.budget,
      eatingStyle:
        parsed.eatingStyle === "extra_healthy" ||
        parsed.eatingStyle === "balanced" ||
        parsed.eatingStyle === "flexible"
          ? parsed.eatingStyle
          : defaults.eatingStyle,
      leftoversMode:
        parsed.leftoversMode === "use_leftovers" ||
        parsed.leftoversMode === "cook_fresh" ||
        parsed.leftoversMode === "auto"
          ? parsed.leftoversMode
          : defaults.leftoversMode,
      mealSlots: Array.isArray(parsed.mealSlots)
        ? parsed.mealSlots.filter((s): s is string => typeof s === "string")
        : defaults.mealSlots,
      onlyEmptySlots:
        typeof parsed.onlyEmptySlots === "boolean"
          ? parsed.onlyEmptySlots
          : defaults.onlyEmptySlots,
    };
  } catch {
    return defaults;
  }
}

export default function AiPlanModal({
  startIso,
  endIso,
  defaultSlotMode,
  onClose,
  onApply,
}: AiPlanModalProps) {
  const [initialPrefs] = useState<SavedAiPrefs>(() => loadSavedAiPrefs());
  const [budget, setBudget] = useState<BudgetPreference>(initialPrefs.budget);
  const [eatingStyle, setEatingStyle] = useState<EatingStyle>(initialPrefs.eatingStyle);
  const [leftoversMode, setLeftoversMode] = useState<LeftoversMode>(initialPrefs.leftoversMode);
  const [fridgeInput, setFridgeInput] = useState("");
  const [fridgeItems, setFridgeItems] = useState<string[]>([]);
  const [mealSlots, setMealSlots] = useState<string[]>(initialPrefs.mealSlots);
  const [onlyEmptySlots, setOnlyEmptySlots] = useState(initialPrefs.onlyEmptySlots);
  const [prompt, setPrompt] = useState("");

  useEffect(() => {
    try {
      window.localStorage.setItem(
        AI_PREFS_STORAGE_KEY,
        JSON.stringify({ budget, eatingStyle, leftoversMode, mealSlots, onlyEmptySlots })
      );
    } catch {
      // ignore storage errors
    }
  }, [budget, eatingStyle, leftoversMode, mealSlots, onlyEmptySlots]);

  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [suggestions, setSuggestions] = useState<AiPlanSuggestionItem[] | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const suggestionKey = (s: AiPlanSuggestionItem) =>
    `${s.date}__${s.meal_slot}__${s.column_id}`;

  const addFridgeItem = () => {
    const parts = fridgeInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setFridgeItems((prev) => Array.from(new Set([...prev, ...parts])));
    setFridgeInput("");
  };

  const toggleSlot = (slot: string) => {
    setMealSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const handleGenerate = async () => {
    if (mealSlots.length === 0) {
      setError("Select at least one meal slot (Breakfast, Lunch, or Dinner).");
      return;
    }
    const pendingParts = fridgeInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const allFridge = Array.from(new Set([...fridgeItems, ...pendingParts]));
    if (pendingParts.length > 0) {
      setFridgeItems(allFridge);
      setFridgeInput("");
    }

    setGenerating(true);
    setError(null);
    try {
      const res = await generateAiPlan({
        start_date: startIso,
        end_date: endIso,
        prompt,
        budget,
        eating_style: eatingStyle,
        leftovers_mode: leftoversMode,
        fridge_ingredients: allFridge,
        meal_slots: mealSlots,
        only_empty_slots: onlyEmptySlots,
        default_slot_mode: defaultSlotMode,
      });
      setSummary(res.summary);
      setSuggestions(res.suggestions);
      setSelectedKeys(new Set(res.suggestions.map(suggestionKey)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate AI meal plan.");
    } finally {
      setGenerating(false);
    }
  };

  const toggleSuggestion = (item: AiPlanSuggestionItem) => {
    const k = suggestionKey(item);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const handleApply = async () => {
    if (!suggestions) return;
    const chosen = suggestions.filter((s) => selectedKeys.has(suggestionKey(s)));
    if (chosen.length === 0) return;
    setApplying(true);
    setError(null);
    try {
      await onApply(chosen);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply suggestions.");
    } finally {
      setApplying(false);
    }
  };

  const selectedCount = suggestions
    ? suggestions.filter((s) => selectedKeys.has(suggestionKey(s))).length
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-vanilla_cream-400 px-5 py-3.5">
          <div>
            <h3 className="text-base font-bold text-hunter_green-200">
              AI Weekly Meal Planner
            </h3>
            <p className="text-xs text-hunter_green-400">
              {startIso} – {endIso} · Picks only from your saved recipes (preview before applying)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm font-bold text-hunter_green-300 hover:bg-vanilla_cream"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-lg border border-blushed_brick-700 bg-blushed_brick-900 px-3 py-2 text-xs font-medium text-blushed_brick-200">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
                Budget
              </label>
              <select
                value={budget}
                onChange={(e) => setBudget(e.target.value as BudgetPreference)}
                className="w-full rounded-lg border border-vanilla_cream-400 bg-white px-2.5 py-1.5 text-xs font-medium text-hunter_green-200 focus:border-hunter_green focus:outline-none"
              >
                <option value="budget">Budget-friendly</option>
                <option value="moderate">Moderate</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
                Eating Style
              </label>
              <select
                value={eatingStyle}
                onChange={(e) => setEatingStyle(e.target.value as EatingStyle)}
                className="w-full rounded-lg border border-vanilla_cream-400 bg-white px-2.5 py-1.5 text-xs font-medium text-hunter_green-200 focus:border-hunter_green focus:outline-none"
              >
                <option value="extra_healthy">Extra healthy</option>
                <option value="balanced">Healthy + treats</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
                Leftovers
              </label>
              <select
                value={leftoversMode}
                onChange={(e) => setLeftoversMode(e.target.value as LeftoversMode)}
                className="w-full rounded-lg border border-vanilla_cream-400 bg-white px-2.5 py-1.5 text-xs font-medium text-hunter_green-200 focus:border-hunter_green focus:outline-none"
              >
                <option value="auto">Auto</option>
                <option value="use_leftovers">Use leftovers</option>
                <option value="cook_fresh">Cook fresh</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
              In the Fridge / Pantry
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={fridgeInput}
                onChange={(e) => setFridgeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addFridgeItem();
                  }
                }}
                placeholder="e.g. chicken, spinach, rice (press Enter)"
                className="flex-1 rounded-lg border border-vanilla_cream-400 bg-white px-3 py-1.5 text-xs text-hunter_green-100 focus:border-hunter_green focus:outline-none"
              />
              <button
                type="button"
                onClick={addFridgeItem}
                className="rounded-lg border border-vanilla_cream-400 bg-white px-3 py-1.5 text-xs font-semibold text-hunter_green-200 shadow-sm hover:bg-vanilla_cream"
              >
                Add
              </button>
            </div>
            {fridgeItems.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {fridgeItems.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full bg-sage_green-800 px-2.5 py-0.5 text-[11px] font-medium text-sage_green-100"
                  >
                    {item}
                    <button
                      type="button"
                      onClick={() =>
                        setFridgeItems((prev) => prev.filter((x) => x !== item))
                      }
                      className="text-sage_green-200 hover:text-blushed_brick"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
                Meals:
              </span>
              {MEAL_SLOT_OPTIONS.map((slot) => (
                <label
                  key={slot}
                  className="flex cursor-pointer items-center gap-1.5 text-xs font-medium capitalize text-hunter_green-200"
                >
                  <input
                    type="checkbox"
                    checked={mealSlots.includes(slot)}
                    onChange={() => toggleSlot(slot)}
                    className="h-3.5 w-3.5 accent-hunter_green"
                  />
                  {slot}
                </label>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-hunter_green-200">
              <input
                type="checkbox"
                checked={onlyEmptySlots}
                onChange={(e) => setOnlyEmptySlots(e.target.checked)}
                className="h-3.5 w-3.5 accent-hunter_green"
              />
              Only empty slots
            </label>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-hunter_green-300">
              Notes / Prompt
            </label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Optional instructions (e.g. light lunches, vegetarian Monday, no seafood)..."
              className="w-full rounded-lg border border-vanilla_cream-400 bg-white px-3 py-2 text-xs text-hunter_green-100 focus:border-hunter_green focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setPrompt(ex)}
                  className="rounded-full border border-vanilla_cream-400 bg-vanilla_cream-800 px-2.5 py-0.5 text-[10px] font-medium text-hunter_green-300 hover:bg-vanilla_cream"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {suggestions !== null && (
            <div className="rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-hunter_green-200">
                  Suggested Meals ({selectedCount} / {suggestions.length} selected)
                </span>
                {summary && (
                  <span className="text-[11px] text-hunter_green-400">{summary}</span>
                )}
              </div>
              {suggestions.length === 0 ? (
                <p className="py-3 text-center text-xs text-hunter_green-400">
                  No empty slots matched your selection.
                </p>
              ) : (
                <ul className="max-h-56 divide-y divide-vanilla_cream-400 overflow-y-auto pr-1">
                  {suggestions.map((s) => {
                    const checked = selectedKeys.has(suggestionKey(s));
                    return (
                      <li key={suggestionKey(s)} className="py-2">
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSuggestion(s)}
                            className="mt-0.5 h-4 w-4 accent-hunter_green"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-hunter_green-200">
                                {s.title}
                              </span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize ${getTagBadgeClass(s.meal_slot)}`}
                              >
                                {s.meal_slot}
                              </span>
                              <span className="rounded-full bg-vanilla_cream px-1.5 py-0.5 text-[10px] font-medium text-hunter_green-300">
                                {s.column_name}
                              </span>
                              {s.leftover_flag && (
                                <span className="rounded-full bg-yellow_green-800 px-1.5 py-0.5 text-[10px] font-medium text-yellow_green-100">
                                  Leftover
                                </span>
                              )}
                              <span className="text-[10px] text-hunter_green-400">
                                {s.date}
                              </span>
                            </div>
                            {s.reason && (
                              <p className="mt-0.5 text-[11px] text-hunter_green-400">
                                {s.reason}
                              </p>
                            )}
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-vanilla_cream-400 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-vanilla_cream-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-hunter_green-200 shadow-sm hover:bg-vanilla_cream"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="rounded-lg border border-vanilla_cream-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-hunter_green-200 shadow-sm hover:bg-vanilla_cream disabled:opacity-50"
          >
            {generating
              ? "Generating..."
              : suggestions !== null
                ? "Regenerate Preview"
                : "Generate Preview"}
          </button>
          {suggestions !== null && selectedCount > 0 && (
            <button
              type="button"
              disabled={applying}
              onClick={() => void handleApply()}
              className="rounded-lg bg-hunter_green px-4 py-1.5 text-xs font-semibold text-vanilla_cream-900 shadow-sm hover:bg-hunter_green-400 disabled:opacity-50"
            >
              {applying ? "Applying..." : `Apply Selected (${selectedCount})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
