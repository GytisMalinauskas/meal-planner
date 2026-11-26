import { useState } from "react";
import type { PlannerColumn, PlannerColumnPayload } from "../types/mealPlan";

interface ColumnManagerModalProps {
  columns: PlannerColumn[];
  onClose: () => void;
  onCreate: (payload: PlannerColumnPayload) => Promise<void>;
  onUpdate: (id: number, payload: Partial<PlannerColumnPayload>) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onReorder: (columnIds: number[]) => Promise<void>;
}

export default function ColumnManagerModal({
  columns,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
}: ColumnManagerModalProps) {
  const [newName, setNewName] = useState("");
  const [newServings, setNewServings] = useState("1");
  const [busy, setBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await onCreate({
        name: newName.trim(),
        default_servings: Math.max(1, Number(newServings) || 1),
        sort_order: columns.length,
      });
      setNewName("");
      setNewServings("1");
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = async (targetId: number) => {
    if (draggedId === null || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const fromIndex = columns.findIndex((c) => c.id === draggedId);
    const toIndex = columns.findIndex((c) => c.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = [...columns];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setDraggedId(null);
    setDragOverId(null);
    await onReorder(reordered.map((c) => c.id));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-hunter_green-100/50 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-vanilla_cream-400 pb-3">
          <div>
            <h2 className="text-lg font-bold text-hunter_green-200">Manage Columns</h2>
            <p className="text-xs text-hunter_green-400">
              Drag and drop to reorder how columns appear on the calendar.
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

        <div className="mt-4 space-y-2.5">
          {columns.map((col) => {
            const isDragging = draggedId === col.id;
            const isDropTarget = dragOverId === col.id && draggedId !== col.id;
            return (
              <div
                key={col.id}
                draggable
                onDragStart={() => setDraggedId(col.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverId(col.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === col.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleDrop(col.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`flex cursor-grab items-center justify-between gap-2 rounded-lg border px-3 py-2 transition active:cursor-grabbing ${
                  isDragging
                    ? "border-sage_green bg-vanilla_cream opacity-50"
                    : isDropTarget
                      ? "border-hunter_green bg-yellow_green-900"
                      : "border-vanilla_cream-400 bg-vanilla_cream-900"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="select-none text-sm font-bold text-hunter_green-400"
                    title="Drag to reorder"
                  >
                    ⋮⋮
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-hunter_green-200">{col.name}</p>
                    <p className="text-xs text-hunter_green-400">
                      Default: {col.default_servings}{" "}
                      {col.default_servings === 1 ? "person" : "people"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextName = window.prompt("Rename column:", col.name);
                      if (nextName && nextName.trim()) {
                        void onUpdate(col.id, { name: nextName.trim() });
                      }
                    }}
                    className="rounded-md px-2 py-1 text-xs font-medium text-hunter_green hover:bg-vanilla_cream"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = window.prompt(
                        `Default servings for "${col.name}":`,
                        String(col.default_servings)
                      );
                      const parsed = Number(next);
                      if (next && !Number.isNaN(parsed) && parsed >= 1) {
                        void onUpdate(col.id, { default_servings: parsed });
                      }
                    }}
                    className="rounded-md px-2 py-1 text-xs font-medium text-sage_green-300 hover:bg-vanilla_cream"
                  >
                    Servings
                  </button>
                  <button
                    type="button"
                    disabled={columns.length <= 1}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete column "${col.name}" and all meals inside it?`
                        )
                      ) {
                        void onDelete(col.id);
                      }
                    }}
                    className="rounded-md px-2 py-1 text-xs font-medium text-blushed_brick hover:bg-blushed_brick-900 disabled:opacity-40"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAdd} className="mt-5 border-t border-vanilla_cream-400 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
            Add New Column
          </p>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Guests, Kids..."
              className="flex-1 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
            />
            <input
              type="number"
              min={1}
              value={newServings}
              onChange={(e) => setNewServings(e.target.value)}
              title="Default servings"
              className="w-16 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-2 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-hunter_green px-3 py-1.5 text-xs font-semibold text-vanilla_cream-900 hover:bg-hunter_green-400 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
