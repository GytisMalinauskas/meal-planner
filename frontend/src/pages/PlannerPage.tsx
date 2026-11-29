import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  clearEntries,
  createColumn,
  createEntry,
  deleteColumn,
  deleteEntry,
  fetchColumns,
  fetchEntries,
  fetchSlotModes,
  reorderColumns,
  restoreEntries,
  setSlotMode,
  updateColumn,
  updateEntry,
} from "../api/mealPlans";
import { deleteRecipe, fetchRecipes, updateRecipe } from "../api/recipes";
import AiPlanModal from "../components/AiPlanModal";
import ColumnManagerModal, { type DefaultSlotMode } from "../components/ColumnManagerModal";
import type { AiPlanSuggestionItem } from "../types/aiPlanner";
import MealEntryModal from "../components/MealEntryModal";
import QuickRecipeSidebar, {
  type PickerCategory,
  type QuickTarget,
} from "../components/QuickRecipeSidebar";
import RecipeDetailModal from "../components/RecipeDetailModal";
import RecipeFormModal from "../components/RecipeFormModal";
import Toast from "../components/Toast";
import {
  MEAL_SLOTS,
  type MealPlanEntry,
  type MealPlanEntryPayload,
  type PlannerColumn,
  type PlannerColumnPayload,
  type SlotMode,
  type SlotPlanMode,
} from "../types/mealPlan";
import type { Recipe, RecipePayload } from "../types/recipe";

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

const EDIT_MODE_TTL_MS = 2 * 60 * 60 * 1000; // Keep manual edit state for 2 hours across reloads

function readSavedEditMode(weekKey: string): boolean | null {
  try {
    const raw = window.localStorage.getItem(`planner_edit_mode:${weekKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { editMode?: boolean; savedAt?: number };
    if (
      typeof parsed.editMode === "boolean" &&
      typeof parsed.savedAt === "number" &&
      Date.now() - parsed.savedAt < EDIT_MODE_TTL_MS
    ) {
      return parsed.editMode;
    }
  } catch {
    // Ignore malformed storage values
  }
  return null;
}

function writeSavedEditMode(weekKey: string, editMode: boolean): void {
  window.localStorage.setItem(
    `planner_edit_mode:${weekKey}`,
    JSON.stringify({ editMode, savedAt: Date.now() })
  );
}

const SLOT_ORDER: Record<string, number> = Object.fromEntries(
  MEAL_SLOTS.map((slot, idx) => [slot, idx])
);

const SLOT_BADGE_STYLE: Record<string, string> = {
  breakfast: "bg-yellow_green-800 text-yellow_green-100",
  lunch: "bg-sage_green-800 text-sage_green-100",
  dinner: "bg-hunter_green-800 text-hunter_green-100",
  other: "bg-vanilla_cream text-hunter_green-200",
  snack: "bg-vanilla_cream-400 text-vanilla_cream-100",
  dessert: "bg-blushed_brick-800 text-blushed_brick-100",
};

interface PlannerPageProps {
  menuButton?: ReactNode;
}

export default function PlannerPage({ menuButton }: PlannerPageProps) {
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [displayWeekStart, setDisplayWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [columns, setColumns] = useState<PlannerColumn[]>([]);
  const [entries, setEntries] = useState<MealPlanEntry[]>([]);
  const [slotModes, setSlotModes] = useState<SlotPlanMode[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    message: string;
    undoPayloads?: MealPlanEntryPayload[];
  } | null>(null);
  const [lastUndo, setLastUndo] = useState<{
    label: string;
    payloads: MealPlanEntryPayload[];
  } | null>(null);
  const [editMode, setEditMode] = useState<boolean>(
    () => readSavedEditMode(toIsoDate(getMonday(new Date()))) ?? false
  );
  const [animateWidth, setAnimateWidth] = useState(false);
  const [quickTarget, setQuickTarget] = useState<QuickTarget | null>(null);
  const [draggedItem, setDraggedItem] = useState<
    | { kind: "recipe"; recipe: Recipe; category: PickerCategory }
    | { kind: "custom"; label: string; category: PickerCategory }
    | { kind: "move"; entry: MealPlanEntry }
    | null
  >(null);
  const [dragOverCell, setDragOverCell] = useState<string | null>(null);
  const lastAutoWeekRef = useRef<string | null>(null);
  const todayRowRef = useRef<HTMLTableRowElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const [defaultSlotMode, setDefaultSlotMode] = useState<DefaultSlotMode>(() => {
    const saved = window.localStorage.getItem("planner_default_slot_mode");
    return saved === "together" || saved === "separate" || saved === "unset"
      ? saved
      : "separate";
  });

  const [manageColsOpen, setManageColsOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [hoveredCard, setHoveredCard] = useState<{
    entry: MealPlanEntry;
    col: PlannerColumn;
    left: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    text: string;
    left: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const tooltipTimerRef = useRef<number | null>(null);
  const [modalTarget, setModalTarget] = useState<{
    date: string;
    columnId: number;
    existing?: MealPlanEntry | null;
  } | null>(null);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const displayWeekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(displayWeekStart, i)),
    [displayWeekStart]
  );

  const startIso = toIsoDate(weekDays[0]);
  const endIso = toIsoDate(weekDays[6]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [colsData, entriesData, modesData, recipesData] = await Promise.all([
        fetchColumns(),
        fetchEntries(startIso, endIso),
        fetchSlotModes(startIso, endIso),
        fetchRecipes(),
      ]);
      setColumns(colsData);
      setEntries(entriesData);
      setSlotModes(modesData);
      setRecipes(recipesData);
      setDisplayWeekStart(weekStart);

      if (lastAutoWeekRef.current === null) {
        lastAutoWeekRef.current = startIso;
        const saved = readSavedEditMode(startIso);
        if (saved !== null) {
          setEditMode(saved);
        } else {
          const colIsTogether = new Map(colsData.map((c) => [c.id, c.is_together]));
          const explicitModes = new Map(
            modesData.map((m) => [`${m.date}__${m.meal_slot}`, m.mode])
          );
          const weekIsFull = weekDays.every((day) => {
            const iso = toIsoDate(day);
            return (["breakfast", "lunch", "dinner"] as const).some((slot) => {
              const slotMode = explicitModes.get(`${iso}__${slot}`);
              return entriesData.some((e) => {
                if (e.date !== iso || e.meal_slot !== slot) return false;
                if (!slotMode) return true;
                const isTogetherCol = colIsTogether.get(e.column_id) ?? false;
                return slotMode === "together" ? isTogetherCol : !isTogetherCol;
              });
            });
          });
          setEditMode(!weekIsFull);
        }
        setQuickTarget(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load weekly planner.");
    } finally {
      setLoading(false);
    }
  }, [startIso, endIso, weekDays]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (loading) return;
    if (todayRowRef.current) {
      todayRowRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    } else if (tableScrollRef.current) {
      tableScrollRef.current.scrollTop = 0;
    }
  }, [loading, startIso, editMode]);

  const recipesById = useMemo(
    () => new Map(recipes.map((r) => [r.id, r])),
    [recipes]
  );

  const openHoverCard = (
    entry: MealPlanEntry,
    col: PlannerColumn,
    el: HTMLElement
  ) => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
    }
    setHoveredCard((prev) => (prev && prev.entry.id === entry.id ? prev : null));
    const rect = el.getBoundingClientRect();
    const popoverWidth = 256;
    const left = Math.min(rect.left, window.innerWidth - popoverWidth - 16);
    const openAbove = rect.bottom + 220 > window.innerHeight;
    hoverOpenTimerRef.current = window.setTimeout(() => {
      hoverOpenTimerRef.current = null;
      setHoveredCard({
        entry,
        col,
        left: Math.max(12, left),
        ...(openAbove
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
      });
    }, 350);
  };

  const keepHoverCardOpen = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const scheduleCloseHoverCard = () => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredCard(null);
    }, 75);
  };

  const showShortTooltip = (
    text: string,
    el: HTMLElement,
    placement: "top" | "bottom" = "bottom"
  ) => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
    }
    const rect = el.getBoundingClientRect();
    tooltipTimerRef.current = window.setTimeout(() => {
      tooltipTimerRef.current = null;
      setHoveredTooltip({
        text,
        left: rect.left + rect.width / 2,
        ...(placement === "top"
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 1 }),
      });
    }, 350);
  };

  const hideShortTooltip = () => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
    setHoveredTooltip(null);
  };

  const handleSaveModalRecipe = async (payload: RecipePayload, existingId?: number) => {
    if (existingId != null) {
      await updateRecipe(existingId, payload);
      await loadAll();
    }
  };

  const handleDeleteModalRecipe = async (id: number) => {
    await deleteRecipe(id);
    setViewingRecipe(null);
    await loadAll();
  };

  const entriesByCell = useMemo(() => {
    const map = new Map<string, MealPlanEntry[]>();
    for (const entry of entries) {
      const key = `${entry.date}__${entry.column_id}`;
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => (SLOT_ORDER[a.meal_slot] ?? 99) - (SLOT_ORDER[b.meal_slot] ?? 99)
      );
    }
    return map;
  }, [entries]);

  const effectiveModeBySlot = useMemo(() => {
    const map = new Map<string, SlotMode>();
    const colIsTogether = new Map(columns.map((c) => [c.id, c.is_together]));

    if (defaultSlotMode !== "unset") {
      for (const day of displayWeekDays) {
        const iso = toIsoDate(day);
        for (const slot of MEAL_SLOTS) {
          map.set(`${iso}__${slot}`, defaultSlotMode);
        }
      }
    }

    for (const entry of entries) {
      const key = `${entry.date}__${entry.meal_slot}`;
      map.set(key, colIsTogether.get(entry.column_id) ? "together" : "separate");
    }
    for (const m of slotModes) {
      map.set(`${m.date}__${m.meal_slot}`, m.mode);
    }
    return map;
  }, [displayWeekDays, defaultSlotMode, slotModes, entries, columns]);

  const handleChangeDefaultSlotMode = (mode: DefaultSlotMode) => {
    setDefaultSlotMode(mode);
    window.localStorage.setItem("planner_default_slot_mode", mode);
    const label =
      mode === "separate" ? "Separate" : mode === "together" ? "Together" : "Flexible";
    setNotice({ message: `Default slot mode set to ${label}` });
  };

  const toRestorePayload = (e: MealPlanEntry): MealPlanEntryPayload => ({
    date: e.date,
    meal_slot: e.meal_slot,
    column_id: e.column_id,
    recipe_id: e.recipe_id,
    custom_meal_name: e.custom_meal_name,
    servings_override: e.servings_override,
    leftover_flag: e.leftover_flag,
  });

  const handleQuickDeleteEntry = async (entry: MealPlanEntry) => {
    setHoveredCard(null);
    const backup = [toRestorePayload(entry)];
    await deleteEntry(entry.id);
    await loadAll();
    const label = entry.recipe_title ?? entry.custom_meal_name ?? "Meal";
    setLastUndo({ label: `Remove "${label}"`, payloads: backup });
    setNotice({
      message: `Removed "${label}"`,
      undoPayloads: backup,
    });
  };

  const handleClearRange = async (start: string, end: string, label: string) => {
    setHoveredCard(null);
    const affected = entries.filter((e) => e.date >= start && e.date <= end);
    if (affected.length === 0) return;
    const backup = affected.map(toRestorePayload);
    await clearEntries(start, end);
    await loadAll();
    setLastUndo({ label: `Clear ${label}`, payloads: backup });
    setNotice({
      message: `Cleared ${affected.length} ${affected.length === 1 ? "meal" : "meals"} (${label})`,
      undoPayloads: backup,
    });
  };

  const handleUndoClear = async (payloads: MealPlanEntryPayload[]) => {
    await restoreEntries(payloads);
    setLastUndo(null);
    await loadAll();
    setNotice({
      message: `Restored ${payloads.length} ${payloads.length === 1 ? "meal" : "meals"}`,
    });
  };

  const handleToggleSlotMode = async (iso: string, slot: string) => {
    const key = `${iso}__${slot}`;
    const current = effectiveModeBySlot.get(key);
    const nextMode: SlotMode = current === "together" ? "separate" : "together";
    const previous = slotModes;
    setSlotModes((prev) => {
      const exists = prev.some((m) => m.date === iso && m.meal_slot === slot);
      return exists
        ? prev.map((m) =>
            m.date === iso && m.meal_slot === slot ? { ...m, mode: nextMode } : m
          )
        : [...prev, { date: iso, meal_slot: slot, mode: nextMode }];
    });
    try {
      await setSlotMode(iso, slot, nextMode);
    } catch (err) {
      setSlotModes(previous);
      setError(err instanceof Error ? err.message : "Failed to switch slot mode.");
    }
  };

  const handleSaveEntry = async (payload: MealPlanEntryPayload, existingId?: number) => {
    if (existingId != null) {
      await updateEntry(existingId, payload);
    } else {
      await createEntry(payload);
    }
    await loadAll();
  };

  const handleDeleteEntry = async (id: number) => {
    await deleteEntry(id);
    await loadAll();
  };

  const handleQuickAddRecipe = async (recipe: Recipe) => {
    if (!quickTarget) return;
    setError(null);
    try {
      await createEntry({
        date: quickTarget.date,
        meal_slot: quickTarget.slot,
        column_id: quickTarget.column.id,
        recipe_id: recipe.id,
        custom_meal_name: null,
        servings_override: null,
        leftover_flag: false,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add meal.");
    }
  };

  const handleQuickAddCustom = async (customName: string) => {
    if (!quickTarget) return;
    setError(null);
    try {
      await createEntry({
        date: quickTarget.date,
        meal_slot: quickTarget.slot,
        column_id: quickTarget.column.id,
        recipe_id: null,
        custom_meal_name: customName,
        servings_override: null,
        leftover_flag: false,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add meal.");
    }
  };

  const resolveDropSlot = (category: PickerCategory, recipe?: Recipe): string => {
    if (category === "breakfast" || category === "lunch" || category === "dinner") {
      return category;
    }
    if (recipe) {
      for (const slot of ["dessert", "snack", "breakfast", "lunch", "dinner"]) {
        if (recipe.tags.includes(slot)) return slot;
      }
    }
    return category === "other" ? "other" : "dinner";
  };

  const handleDropOnCell = async (iso: string, col: PlannerColumn) => {
    setDragOverCell(null);
    if (!draggedItem) return;
    const item = draggedItem;
    setDraggedItem(null);

    if (item.kind === "move") {
      if (item.entry.date === iso && item.entry.column_id === col.id) return;
      setError(null);
      try {
        await updateEntry(item.entry.id, { date: iso, column_id: col.id });
        await loadAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not move meal here.");
      }
      return;
    }

    const slot =
      item.kind === "recipe"
        ? resolveDropSlot(item.category, item.recipe)
        : resolveDropSlot(item.category);
    setError(null);
    try {
      await createEntry({
        date: iso,
        meal_slot: slot,
        column_id: col.id,
        recipe_id: item.kind === "recipe" ? item.recipe.id : null,
        custom_meal_name: item.kind === "custom" ? item.label : null,
        servings_override: null,
        leftover_flag: false,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop meal here.");
    }
  };

  const handleCreateColumn = async (payload: PlannerColumnPayload) => {
    await createColumn(payload);
    await loadAll();
  };

  const handleUpdateColumn = async (id: number, payload: Partial<PlannerColumnPayload>) => {
    await updateColumn(id, payload);
    await loadAll();
  };

  const handleDeleteColumn = async (id: number) => {
    await deleteColumn(id);
    await loadAll();
  };

  const handleReorderColumns = async (columnIds: number[]) => {
    const updated = await reorderColumns(columnIds);
    setColumns(updated);
  };

  const handleApplyAiSuggestions = async (items: AiPlanSuggestionItem[]) => {
    await Promise.all(
      items.map((item) =>
        createEntry({
          date: item.date,
          meal_slot: item.meal_slot,
          column_id: item.column_id,
          recipe_id: item.recipe_id,
          custom_meal_name: item.custom_meal_name,
          servings_override: null,
          leftover_flag: item.leftover_flag,
        })
      )
    );
    await loadAll();
    setNotice({
      message: `Applied ${items.length} AI meal ${items.length === 1 ? "suggestion" : "suggestions"}`,
    });
  };

  const todayIso = toIsoDate(new Date());

  const weekNavControls = (
    <div className="flex overflow-hidden rounded-lg border border-vanilla_cream-400 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setWeekStart((d) => addDays(d, -7))}
        className="px-3 py-1.5 text-xs font-semibold text-hunter_green-200 hover:bg-vanilla_cream"
      >
        ← Prev
      </button>
      <button
        type="button"
        onClick={() => setWeekStart(getMonday(new Date()))}
        className="border-x border-vanilla_cream-400 px-3 py-1.5 text-xs font-semibold text-hunter_green hover:bg-vanilla_cream"
      >
        This Week
      </button>
      <button
        type="button"
        onClick={() => setWeekStart((d) => addDays(d, 7))}
        className="px-3 py-1.5 text-xs font-semibold text-hunter_green-200 hover:bg-vanilla_cream"
      >
        Next →
      </button>
    </div>
  );

  return (
    <div
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === "max-width") {
          setAnimateWidth(false);
        }
      }}
      className={`mx-auto w-full space-y-4 ${
        animateWidth ? "transition-[max-width] duration-650 ease-in-out " : ""
      }${editMode ? "max-w-7xl" : "max-w-5xl"}`}
    >
      <div className="flex gap-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {menuButton}
            <div>
              <h2 className="text-2xl font-bold text-hunter_green-200">Weekly Meal Calendar</h2>
              <p className="text-sm text-hunter_green-400">
                {displayWeekDays[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} –{" "}
                {displayWeekDays[6].toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="rounded-lg border border-vanilla_cream-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-hunter_green-200 shadow-sm transition hover:bg-vanilla_cream"
            >
              ✨ AI Plan
            </button>
            <button
              type="button"
              onClick={() => {
                setAnimateWidth(true);
                setEditMode((v) => {
                  const next = !v;
                  writeSavedEditMode(startIso, next);
                  if (!next) setQuickTarget(null);
                  return next;
                });
              }}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                editMode
                  ? "border-vanilla_cream-400 bg-white text-hunter_green-200 shadow-sm hover:bg-vanilla_cream"
                  : "border-vanilla_cream-400 bg-vanilla_cream-800 text-hunter_green-200 hover:bg-vanilla_cream"
              }`}
            >
              {editMode ? "✓ Finish" : "Edit Plan"}
            </button>
            {editMode && lastUndo && (
              <button
                type="button"
                onClick={() => void handleUndoClear(lastUndo.payloads)}
                title={`Undo: ${lastUndo.label}`}
                className="rounded-lg border border-hunter_green bg-yellow_green px-3 py-1.5 text-xs font-semibold text-yellow_green-100 hover:bg-yellow_green-400"
              >
                ↺ Undo ({lastUndo.payloads.length})
              </button>
            )}
            {editMode && entries.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearRange(startIso, endIso, "this week")}
                className="rounded-lg border border-blushed_brick-700 bg-vanilla_cream-800 px-3 py-1.5 text-xs font-semibold text-blushed_brick hover:bg-blushed_brick-900"
              >
                Clear Week
              </button>
            )}
            {editMode && (
              <button
                type="button"
                onClick={() => setManageColsOpen(true)}
                className="rounded-lg bg-sage_green px-3.5 py-1.5 text-xs font-semibold text-vanilla_cream-900 hover:bg-sage_green-400"
              >
                Manage Columns ({columns.length})
              </button>
            )}
          </div>
        </div>
        {editMode && <div className="hidden lg:block lg:w-72 lg:shrink-0" />}
      </div>

      {error && (
        <Toast message={error} variant="error" onDismiss={() => setError(null)} />
      )}
      {!error && notice && (
        <Toast
          message={notice.message}
          variant="success"
          actionLabel={notice.undoPayloads ? "Undo" : undefined}
          onAction={
            notice.undoPayloads
              ? () => {
                  const payloads = notice.undoPayloads!;
                  void handleUndoClear(payloads);
                }
              : undefined
          }
          onDismiss={() => setNotice(null)}
        />
      )}

      {loading ? (
        <p className="text-sm text-hunter_green-400">Loading weekly calendar...</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
            <div className="min-w-0 flex-1">
              <div
                ref={tableScrollRef}
                className="h-[calc(100vh-145px)] overflow-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 shadow-sm"
              >
              <table
                className="w-full table-fixed border-collapse text-left"
                style={{ minWidth: `${128 + columns.length * 190}px` }}
              >
              <thead className="sticky top-0 z-10 bg-hunter_green">
                <tr className="border-b border-vanilla_cream-400 bg-hunter_green text-vanilla_cream-900">
                  <th className="w-32 bg-hunter_green px-2.5 py-2.5 text-xs font-semibold uppercase tracking-wide">
                    Day
                  </th>
                  {columns.map((col) => (
                    <th
                      key={col.id}
                      className="border-l border-hunter_green-400 bg-hunter_green px-3 py-2.5 text-xs font-semibold uppercase tracking-wide"
                    >
                    <span>{col.name}</span>
                    <span className="ml-1.5 rounded bg-hunter_green-400 px-1.5 py-0.5 text-[10px] font-normal">
                      {col.default_servings}p
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-vanilla_cream-400">
              {displayWeekDays.map((day) => {
                const iso = toIsoDate(day);
                const isToday = iso === todayIso;
                const isPast = iso < todayIso;
                return (
                  <tr
                    key={iso}
                    ref={isToday ? todayRowRef : undefined}
                    style={{ height: "calc((100vh - 190px) / 7)" }}
                    className={
                      isToday
                        ? "bg-yellow_green-800/45"
                        : isPast
                          ? "bg-vanilla_cream/60 opacity-50"
                          : "hover:bg-vanilla_cream-900/50"
                    }
                  >
                    <td
                      className={`px-2.5 py-1.5 align-top ${
                        isToday ? "shadow-[inset_4px_0_0_0_#386641]" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className={`text-xs font-bold ${
                              isToday ? "text-hunter_green" : "text-hunter_green-200"
                            }`}
                          >
                            {day.toLocaleDateString(undefined, { weekday: "short" })}
                          </span>
                          <span className="text-[11px] text-hunter_green-400">
                            {day.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                          </span>
                        </div>
                        {editMode && entries.some((e) => e.date === iso) && (
                          <button
                            type="button"
                            onClick={() => {
                              hideShortTooltip();
                              void handleClearRange(
                                iso,
                                iso,
                                day.toLocaleDateString(undefined, { weekday: "short" })
                              );
                            }}
                            onMouseEnter={(e) =>
                              showShortTooltip(
                                "Clear all meals for this day",
                                e.currentTarget,
                                "top"
                              )
                            }
                            onMouseLeave={hideShortTooltip}
                            aria-label="Clear all meals for this day"
                            className="flex items-center justify-center rounded p-1 text-blushed_brick-400 transition hover:bg-blushed_brick-900 hover:text-blushed_brick"
                          >
                            <svg
                              className="h-3.5 w-3.5"
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M2.5 4h11" />
                              <path d="M6 4V2.75A.75.75 0 0 1 6.75 2h2.5a.75.75 0 0 1 .75.75V4" />
                              <path d="M4 4l.75 9a1 1 0 0 0 1 .92h4.5a1 1 0 0 0 1-.92L12 4" />
                              <path d="M6.75 6.75v4.5M9.25 6.75v4.5" />
                            </svg>
                          </button>
                        )}
                      </div>
                      {editMode && columns.length > 1 && (
                        <div className="mt-1.5 grid grid-cols-3 gap-1">
                          {(["breakfast", "lunch", "dinner"] as const).map((slot) => {
                            const mode = effectiveModeBySlot.get(`${iso}__${slot}`);
                            const initial = slot[0].toUpperCase();
                            const modeChar =
                              mode === "together" ? "T" : mode === "separate" ? "S" : "";
                            return (
                              <button
                                key={slot}
                                type="button"
                                onClick={() => void handleToggleSlotMode(iso, slot)}
                                onMouseEnter={(e) =>
                                  showShortTooltip(
                                    `${slot.charAt(0).toUpperCase() + slot.slice(1)} · ${
                                      mode === "together"
                                        ? "Together"
                                        : mode === "separate"
                                          ? "Separate"
                                          : "Unset"
                                    }`,
                                    e.currentTarget
                                  )
                                }
                                onMouseLeave={hideShortTooltip}
                                className={`rounded px-1 py-0.5 text-center text-[10px] font-semibold transition ${
                                  mode === "together"
                                    ? "bg-hunter_green text-vanilla_cream-900"
                                    : mode === "separate"
                                      ? "border border-sage_green-600 bg-sage_green-900 text-hunter_green-200"
                                      : "border border-vanilla_cream-400 bg-vanilla_cream-900 text-hunter_green-300 hover:bg-vanilla_cream"
                                }`}
                              >
                                {initial}
                                {modeChar ? `·${modeChar}` : ""}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    {columns.map((col) => {
                      const cellEntries = entriesByCell.get(`${iso}__${col.id}`) ?? [];
                      const cellKey = `${iso}__${col.id}`;
                      const isTargetCell =
                        quickTarget?.date === iso && quickTarget?.column.id === col.id;
                      const isDropHover = dragOverCell === cellKey;
                      return (
                        <td
                          key={col.id}
                          onDragOver={(e) => {
                            if (!editMode || !draggedItem) return;
                            e.preventDefault();
                            setDragOverCell(cellKey);
                          }}
                          onDragLeave={() => {
                            if (dragOverCell === cellKey) setDragOverCell(null);
                          }}
                          onDrop={(e) => {
                            if (!editMode || !draggedItem) return;
                            e.preventDefault();
                            void handleDropOnCell(iso, col);
                          }}
                          className={`border-l border-vanilla_cream-400 px-2 py-1.5 align-top transition ${
                            isDropHover
                              ? "bg-yellow_green-800/40 ring-2 ring-inset ring-sage_green"
                              : isTargetCell
                                ? "bg-yellow_green-900/40 ring-2 ring-inset ring-hunter_green"
                                : ""
                          }`}
                        >
                          <div className="space-y-1">
                            {cellEntries.map((entry) => {
                              const label =
                                entry.recipe_title ?? entry.custom_meal_name ?? "Meal";
                              const slotMode = effectiveModeBySlot.get(
                                `${iso}__${entry.meal_slot}`
                              );
                              const isEntryInactive =
                                (slotMode === "together" && !col.is_together) ||
                                (slotMode === "separate" && col.is_together);
                              if (!editMode && isEntryInactive) {
                                return null;
                              }
                              const badgeClass =
                                SLOT_BADGE_STYLE[entry.meal_slot] ??
                                "bg-vanilla_cream text-hunter_green-200";
                              return (
                                <div
                                  key={entry.id}
                                  onMouseEnter={(e) => {
                                    if (!draggedItem) {
                                      openHoverCard(entry, col, e.currentTarget);
                                    }
                                  }}
                                  onMouseLeave={scheduleCloseHoverCard}
                                  className={`flex items-stretch overflow-hidden rounded border border-vanilla_cream-400 bg-vanilla_cream-900 transition ${
                                    isEntryInactive
                                      ? editMode
                                        ? "opacity-40 hover:opacity-75"
                                        : "pointer-events-none select-none opacity-35"
                                      : "hover:border-sage_green"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    disabled={isEntryInactive && !editMode}
                                    draggable={editMode}
                                    onDragStart={(e) => {
                                      if (!editMode) return;
                                      setHoveredCard(null);
                                      e.dataTransfer.setData("text/plain", String(entry.id));
                                      e.dataTransfer.effectAllowed = "move";
                                      setDraggedItem({ kind: "move", entry });
                                    }}
                                    onDragEnd={() => {
                                      setDraggedItem(null);
                                      setDragOverCell(null);
                                    }}
                                    onClick={() => {
                                      if (isEntryInactive) return;
                                      setModalTarget({
                                        date: iso,
                                        columnId: col.id,
                                        existing: entry,
                                      });
                                    }}
                                    title={
                                      isEntryInactive
                                        ? `${entry.meal_slot} is currently set to ${slotMode}${
                                            editMode ? " (drag to move)" : ""
                                          }`
                                        : entry.recipe_id && entry.custom_meal_name
                                          ? `${entry.meal_slot}: ${label} — ${entry.custom_meal_name}`
                                          : `${entry.meal_slot}: ${label}`
                                    }
                                    className={`flex min-w-0 flex-1 items-center justify-between gap-2 py-1 pl-2 text-left ${
                                      editMode
                                        ? "cursor-grab pr-1.5 active:cursor-grabbing"
                                        : "pr-2"
                                    }`}
                                  >
                                    <span className="truncate text-xs font-medium text-hunter_green-100">
                                      {label}
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1">
                                      {entry.leftover_flag && (
                                        <span className="rounded bg-yellow_green-800 px-1 text-[9px] font-semibold text-yellow_green-100">
                                          L
                                        </span>
                                      )}
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${badgeClass}`}
                                      >
                                        {entry.meal_slot}
                                      </span>
                                    </span>
                                  </button>
                                  {editMode && !isEntryInactive && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleQuickDeleteEntry(entry);
                                      }}
                                      title="Remove meal"
                                      aria-label={`Remove ${label}`}
                                      className="flex shrink-0 items-center justify-center px-2 text-gray-400 transition hover:bg-blushed_brick-900 hover:text-blushed_brick"
                                    >
                                      <svg
                                        className="h-3.5 w-3.5"
                                        viewBox="0 0 16 16"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                      >
                                        <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                                      </svg>
                                    </button>
                                  )}
                                </div>
                              );
                            })}

                            {editMode && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {(["breakfast", "lunch", "dinner"] as const).map((slot) => {
                                  const slotMode = effectiveModeBySlot.get(`${iso}__${slot}`);
                                  const slotDisabled =
                                    (slotMode === "together" && !col.is_together) ||
                                    (slotMode === "separate" && col.is_together);
                                  const isSelectedSlot =
                                    isTargetCell && quickTarget?.slot === slot;
                                  return (
                                    <button
                                      key={slot}
                                      type="button"
                                      disabled={slotDisabled}
                                      onClick={() =>
                                        setQuickTarget(
                                          isSelectedSlot
                                            ? null
                                            : { date: iso, column: col, slot }
                                        )
                                      }
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium capitalize transition ${
                                        slotDisabled
                                          ? "pointer-events-none bg-vanilla_cream/40 text-hunter_green-400 opacity-30"
                                          : isSelectedSlot
                                            ? "bg-hunter_green text-vanilla_cream-900 shadow-sm"
                                            : "bg-vanilla_cream/80 text-hunter_green-300 hover:bg-vanilla_cream-400/60 hover:text-hunter_green-100"
                                      }`}
                                    >
                                      {slot}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQuickTarget(
                                      isTargetCell && quickTarget?.slot === "other"
                                        ? null
                                        : { date: iso, column: col, slot: "other" }
                                    )
                                  }
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
                                    isTargetCell && quickTarget?.slot === "other"
                                      ? "bg-hunter_green text-vanilla_cream-900 shadow-sm"
                                      : "bg-vanilla_cream/80 text-hunter_green-400 hover:bg-vanilla_cream-400/60 hover:text-hunter_green-100"
                                  }`}
                                >
                                  Other
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </div>

        {editMode && (
          <div className="w-full lg:relative lg:w-72 lg:shrink-0">
            <QuickRecipeSidebar
              target={quickTarget}
              recipes={recipes}
              onPickRecipe={handleQuickAddRecipe}
              onAddCustom={handleQuickAddCustom}
              onClearTarget={() => setQuickTarget(null)}
              onDragRecipeStart={(recipe, category) =>
                setDraggedItem({ kind: "recipe", recipe, category })
              }
              onDragCustomStart={(label, category) =>
                setDraggedItem({ kind: "custom", label, category })
              }
              onDragEnd={() => {
                setDraggedItem(null);
                setDragOverCell(null);
              }}
            />
          </div>
        )}
      </div>

      <div className="flex gap-4">
        <div className="flex min-w-0 flex-1 justify-center">{weekNavControls}</div>
        {editMode && <div className="hidden lg:block lg:w-72 lg:shrink-0" />}
      </div>
    </div>
      )}

      {manageColsOpen && (
        <ColumnManagerModal
          columns={columns}
          defaultSlotMode={defaultSlotMode}
          onChangeDefaultSlotMode={handleChangeDefaultSlotMode}
          onNotify={(message) => setNotice({ message })}
          onClose={() => setManageColsOpen(false)}
          onCreate={handleCreateColumn}
          onUpdate={handleUpdateColumn}
          onDelete={handleDeleteColumn}
          onReorder={handleReorderColumns}
        />
      )}

      {modalTarget && (
        <MealEntryModal
          initialDate={modalTarget.date}
          initialColumnId={modalTarget.columnId}
          existing={modalTarget.existing}
          columns={columns}
          recipes={recipes}
          onClose={() => setModalTarget(null)}
          onSave={handleSaveEntry}
          onDelete={handleDeleteEntry}
        />
      )}

      {viewingRecipe && (
        <RecipeDetailModal
          recipe={viewingRecipe}
          onClose={() => setViewingRecipe(null)}
          onEdit={(r) => {
            setViewingRecipe(null);
            setEditingRecipe(r);
          }}
          onDelete={handleDeleteModalRecipe}
        />
      )}

      {editingRecipe && (
        <RecipeFormModal
          initial={editingRecipe}
          onClose={() => setEditingRecipe(null)}
          onSave={handleSaveModalRecipe}
        />
      )}

      {aiModalOpen && (
        <AiPlanModal
          startIso={startIso}
          endIso={endIso}
          defaultSlotMode={defaultSlotMode}
          onClose={() => setAiModalOpen(false)}
          onApply={handleApplyAiSuggestions}
        />
      )}

      {hoveredTooltip && (
        <div
          style={{
            left: hoveredTooltip.left,
            top: hoveredTooltip.top,
            bottom: hoveredTooltip.bottom,
            transform: "translateX(-50%)",
          }}
          className="pointer-events-none fixed z-50 whitespace-nowrap rounded-md border border-vanilla_cream-400 bg-vanilla_cream-900 px-2 py-0.5 text-[11px] font-semibold text-hunter_green-200 shadow-md"
        >
          {hoveredTooltip.text}
        </div>
      )}

      {hoveredCard && !draggedItem && (() => {
        const { entry, col, left, top, bottom } = hoveredCard;
        const label = entry.recipe_title ?? entry.custom_meal_name ?? "Meal";
        const linkedRecipe =
          entry.recipe_id != null ? recipesById.get(entry.recipe_id) : undefined;
        const badgeClass =
          SLOT_BADGE_STYLE[entry.meal_slot] ?? "bg-vanilla_cream text-hunter_green-200";
        return (
          <div
            onMouseEnter={keepHoverCardOpen}
            onMouseLeave={scheduleCloseHoverCard}
            style={{ left, top, bottom }}
            className="fixed z-50 w-64 rounded-lg border border-vanilla_cream-400 bg-white p-3 text-left shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-hunter_green-200">{label}</p>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${badgeClass}`}
              >
                {entry.meal_slot}
              </span>
            </div>

            <p className="mt-1 text-[11px] text-hunter_green-400">
              {entry.servings_override ?? col.default_servings}{" "}
              {(entry.servings_override ?? col.default_servings) === 1 ? "person" : "people"}
              {linkedRecipe?.prep_minutes ? ` · ${linkedRecipe.prep_minutes} min` : ""}
              {entry.leftover_flag ? " · Leftover" : ""}
            </p>

            {linkedRecipe ? (
              <>
                {linkedRecipe.ingredients.length > 0 ? (
                  <ul className="mt-2 space-y-0.5 border-t border-vanilla_cream-400 pt-2 text-[11px] text-hunter_green-200">
                    {linkedRecipe.ingredients.slice(0, 4).map((ing) => (
                      <li key={ing.id} className="truncate">
                        • {ing.quantity != null ? `${ing.quantity} ` : ""}
                        {ing.unit ? `${ing.unit} ` : ""}
                        {ing.name}
                      </li>
                    ))}
                    {linkedRecipe.ingredients.length > 4 && (
                      <li className="text-[10px] italic text-hunter_green-400">
                        +{linkedRecipe.ingredients.length - 4} more...
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="mt-2 border-t border-vanilla_cream-400 pt-2 text-[11px] italic text-hunter_green-400">
                    No ingredients listed
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setHoveredCard(null);
                    setViewingRecipe(linkedRecipe);
                  }}
                  className="mt-2.5 w-full rounded bg-vanilla_cream px-2 py-1 text-center text-[11px] font-semibold text-hunter_green hover:bg-vanilla_cream-400"
                >
                  View Full Recipe →
                </button>
              </>
            ) : (
              <p className="mt-1.5 text-[11px] italic text-hunter_green-400">
                Custom meal (no linked recipe)
              </p>
            )}
          </div>
        );
      })()}
    </div>
  );
}
