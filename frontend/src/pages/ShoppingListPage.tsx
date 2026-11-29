import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  addManualItem,
  clearCheckedItems,
  deleteShoppingItem,
  fetchShoppingList,
  generateShoppingList,
  toggleShoppingItem,
} from "../api/shoppingList";
import Toast from "../components/Toast";
import { COMMON_UNITS } from "../types/recipe";
import type { ShoppingListItem, SkippedMealNote } from "../types/shoppingList";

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

interface ShoppingListPageProps {
  menuButton?: ReactNode;
}

export default function ShoppingListPage({ menuButton }: ShoppingListPageProps) {
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [skippedMeals, setSkippedMeals] = useState<SkippedMealNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [includePastDays, setIncludePastDays] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newUnit, setNewUnit] = useState("pcs");

  const startIso = useMemo(() => toIsoDate(weekStart), [weekStart]);
  const endIso = useMemo(() => toIsoDate(addDays(weekStart, 6)), [weekStart]);
  const todayIso = toIsoDate(new Date());
  const isEntireWeekPast = endIso < todayIso;

  const loadList = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchShoppingList(startIso);
      setItems(data.items);
      setSkippedMeals(data.skipped_meals);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shopping list.");
    } finally {
      setLoading(false);
    }
  }, [startIso]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const data = await generateShoppingList(startIso, endIso, includePastDays);
      setItems(data.items);
      setSkippedMeals(data.skipped_meals);
      setNotice(
        `Generated ${data.items.length} ${data.items.length === 1 ? "item" : "items"} for this week`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate shopping list.");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggle = async (item: ShoppingListItem) => {
    const nextChecked = !item.checked;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, checked: nextChecked } : i))
    );
    try {
      await toggleShoppingItem(item.id, nextChecked);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update item.");
      await loadList();
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const qty = newQty.trim() ? Number(newQty) : null;
    try {
      await addManualItem({
        week_start: startIso,
        ingredient_name: newName.trim(),
        total_quantity: qty && !Number.isNaN(qty) && qty > 0 ? qty : null,
        unit: qty ? newUnit || null : null,
      });
      setNewName("");
      setNewQty("");
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add item.");
    }
  };

  const handleDelete = async (id: number) => {
    await deleteShoppingItem(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleClearChecked = async () => {
    const res = await clearCheckedItems(startIso);
    if (res.deleted > 0) {
      setNotice(`Cleared ${res.deleted} checked ${res.deleted === 1 ? "item" : "items"}`);
      await loadList();
    }
  };

  const checkedCount = items.filter((i) => i.checked).length;

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {menuButton}
          <div>
            <h2 className="text-2xl font-bold text-hunter_green-200">Shopping List</h2>
            <p className="text-sm text-hunter_green-400">
              {weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })} –{" "}
              {addDays(weekStart, 6).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          </div>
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

          <label className="flex items-center gap-1.5 text-xs font-medium text-hunter_green-200">
            <input
              type="checkbox"
              checked={includePastDays}
              onChange={(e) => setIncludePastDays(e.target.checked)}
              className="h-3.5 w-3.5 accent-hunter_green"
            />
            Include past days
          </label>

          <button
            type="button"
            disabled={generating || (isEntireWeekPast && !includePastDays)}
            title={
              isEntireWeekPast && !includePastDays
                ? "Check 'Include past days' to generate a past week"
                : undefined
            }
            onClick={() => void handleGenerate()}
            className="rounded-lg bg-hunter_green px-4 py-2 text-xs font-semibold text-vanilla_cream-900 hover:bg-hunter_green-400 disabled:opacity-50"
          >
            {generating ? "Generating..." : "Generate Shopping List"}
          </button>
        </div>
      </div>

      <form
        onSubmit={handleAddManual}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-3"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Add extra item (e.g., Paper towels, Olive oil)..."
          className="min-w-[200px] flex-1 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
        />
        <input
          type="number"
          step="any"
          min="0"
          value={newQty}
          onChange={(e) => setNewQty(e.target.value)}
          placeholder="Qty"
          className="w-20 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2.5 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
        />
        <select
          value={newUnit}
          onChange={(e) => setNewUnit(e.target.value)}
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
          type="submit"
          disabled={!newName.trim()}
          className="rounded-lg bg-sage_green px-3.5 py-1.5 text-xs font-semibold text-vanilla_cream-900 hover:bg-sage_green-400 disabled:opacity-40"
        >
          + Add Item
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-hunter_green-400">Loading shopping list...</p>
      ) : (
        <div className="rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-vanilla_cream-400 pb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
              Items ({items.length - checkedCount} remaining)
            </span>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={() => void handleClearChecked()}
                className="text-xs font-semibold text-blushed_brick hover:underline"
              >
                Clear Checked ({checkedCount})
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="py-8 text-center text-sm text-hunter_green-400">
              No items yet. Click <strong>Generate Shopping List</strong> to pull ingredients from
              this week&apos;s active meals.
            </p>
          ) : (
            <ul className="divide-y divide-vanilla_cream-400">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <label className="flex flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => void handleToggle(item)}
                      className="h-4 w-4 accent-hunter_green"
                    />
                    <span
                      className={`text-sm font-medium ${
                        item.checked
                          ? "text-hunter_green-400 line-through"
                          : "text-hunter_green-100"
                      }`}
                    >
                      {item.total_quantity != null ? `${item.total_quantity} ` : ""}
                      {item.unit ? `${item.unit} ` : ""}
                      {item.ingredient_name}
                    </span>
                    {item.is_manual && (
                      <span className="rounded-full bg-vanilla_cream px-2 py-0.5 text-[10px] font-medium text-hunter_green-300">
                        manual
                      </span>
                    )}
                    {item.has_past_days && (
                      <span className="rounded-full bg-blushed_brick-900 px-2 py-0.5 text-[10px] font-medium text-blushed_brick-200">
                        includes past
                      </span>
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    title="Remove item"
                    className="rounded px-1.5 py-0.5 text-xs font-bold text-gray-400 hover:bg-blushed_brick-900 hover:text-blushed_brick"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {skippedMeals.length > 0 && (
        <div className="rounded-xl border border-vanilla_cream-400 bg-vanilla_cream p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
            Not Included ({skippedMeals.length} planned meals without ingredients)
          </h3>
          <ul className="mt-2 space-y-1 text-xs text-hunter_green-200">
            {skippedMeals.map((m, idx) => (
              <li key={`${m.date}-${m.meal_slot}-${m.column_name}-${idx}`}>
                <strong>{m.meal_name}</strong> ({m.date} · {m.meal_slot} · {m.column_name}) —{" "}
                <span className="text-hunter_green-400">{m.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <Toast message={error} variant="error" onDismiss={() => setError(null)} />}
      {!error && notice && (
        <Toast message={notice} variant="success" onDismiss={() => setNotice(null)} />
      )}
    </div>
  );
}
