import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createColumn,
  createEntry,
  deleteColumn,
  deleteEntry,
  fetchColumns,
  fetchEntries,
  reorderColumns,
  updateColumn,
  updateEntry,
} from "../api/mealPlans";
import { fetchRecipes } from "../api/recipes";
import ColumnManagerModal from "../components/ColumnManagerModal";
import MealEntryModal from "../components/MealEntryModal";
import {
  MEAL_SLOTS,
  type MealPlanEntry,
  type MealPlanEntryPayload,
  type PlannerColumn,
  type PlannerColumnPayload,
} from "../types/mealPlan";
import type { Recipe } from "../types/recipe";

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

const SLOT_ORDER: Record<string, number> = Object.fromEntries(
  MEAL_SLOTS.map((slot, idx) => [slot, idx])
);

export default function PlannerPage() {
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [columns, setColumns] = useState<PlannerColumn[]>([]);
  const [entries, setEntries] = useState<MealPlanEntry[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [manageColsOpen, setManageColsOpen] = useState(false);
  const [modalTarget, setModalTarget] = useState<{
    date: string;
    columnId: number;
    existing?: MealPlanEntry | null;
  } | null>(null);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const startIso = toIsoDate(weekDays[0]);
  const endIso = toIsoDate(weekDays[6]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [colsData, entriesData, recipesData] = await Promise.all([
        fetchColumns(),
        fetchEntries(startIso, endIso),
        fetchRecipes(),
      ]);
      setColumns(colsData);
      setEntries(entriesData);
      setRecipes(recipesData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load weekly planner.");
    } finally {
      setLoading(false);
    }
  }, [startIso, endIso]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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

  const todayIso = toIsoDate(new Date());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-hunter_green-200">Weekly Meal Calendar</h2>
          <p className="text-sm text-hunter_green-400">
            {weekDays[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} –{" "}
            {weekDays[6].toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-800">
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

          <button
            type="button"
            onClick={() => setManageColsOpen(true)}
            className="rounded-lg bg-sage_green px-3.5 py-1.5 text-xs font-semibold text-vanilla_cream-900 hover:bg-sage_green-400"
          >
            Manage Columns ({columns.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-blushed_brick-900 px-4 py-3 text-sm text-blushed_brick-200">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-hunter_green-400">Loading weekly calendar...</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 shadow-sm">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-vanilla_cream-400 bg-hunter_green text-vanilla_cream-900">
                <th className="w-32 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide">
                  Day
                </th>
                {columns.map((col) => (
                  <th
                    key={col.id}
                    className="border-l border-hunter_green-400 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide"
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
              {weekDays.map((day) => {
                const iso = toIsoDate(day);
                const isToday = iso === todayIso;
                return (
                  <tr
                    key={iso}
                    className={isToday ? "bg-yellow_green-900/50" : "hover:bg-vanilla_cream-900/50"}
                  >
                    <td className="px-3 py-3 align-top">
                      <div className="text-sm font-bold text-hunter_green-200">
                        {day.toLocaleDateString(undefined, { weekday: "short" })}
                      </div>
                      <div className="text-xs text-hunter_green-400">
                        {day.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      </div>
                    </td>

                    {columns.map((col) => {
                      const cellEntries = entriesByCell.get(`${iso}__${col.id}`) ?? [];
                      return (
                        <td
                          key={col.id}
                          className="border-l border-vanilla_cream-400 px-2.5 py-2.5 align-top"
                        >
                          <div className="space-y-1.5">
                            {cellEntries.map((entry) => {
                              const label =
                                entry.recipe_title ?? entry.custom_meal_name ?? "Meal";
                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  onClick={() =>
                                    setModalTarget({
                                      date: iso,
                                      columnId: col.id,
                                      existing: entry,
                                    })
                                  }
                                  className="block w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-left transition hover:border-sage_green"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[10px] font-semibold uppercase text-sage_green-300">
                                      {entry.meal_slot}
                                    </span>
                                    {entry.leftover_flag && (
                                      <span className="rounded bg-yellow_green-800 px-1 py-0.5 text-[9px] font-semibold text-yellow_green-100">
                                        leftover
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 text-xs font-semibold text-hunter_green-100">
                                    {label}
                                  </div>
                                  {entry.recipe_id && entry.custom_meal_name && (
                                    <div className="text-[11px] text-hunter_green-400">
                                      {entry.custom_meal_name}
                                    </div>
                                  )}
                                </button>
                              );
                            })}

                            <button
                              type="button"
                              onClick={() =>
                                setModalTarget({ date: iso, columnId: col.id, existing: null })
                              }
                              className="w-full rounded-md border border-dashed border-vanilla_cream-400 py-1 text-[11px] font-medium text-hunter_green-400 transition hover:border-sage_green hover:bg-vanilla_cream hover:text-hunter_green-200"
                            >
                              + Add
                            </button>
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
      )}

      {manageColsOpen && (
        <ColumnManagerModal
          columns={columns}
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
    </div>
  );
}
