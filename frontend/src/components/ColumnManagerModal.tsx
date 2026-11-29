import { useState } from "react";
import type { PlannerColumn, PlannerColumnPayload, SlotMode } from "../types/mealPlan";

export type DefaultSlotMode = SlotMode | "unset";

interface ColumnManagerModalProps {
  columns: PlannerColumn[];
  defaultSlotMode: DefaultSlotMode;
  onChangeDefaultSlotMode: (mode: DefaultSlotMode) => void;
  onNotify: (message: string) => void;
  onClose: () => void;
  onCreate: (payload: PlannerColumnPayload) => Promise<void>;
  onUpdate: (id: number, payload: Partial<PlannerColumnPayload>) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onReorder: (columnIds: number[]) => Promise<void>;
}

export default function ColumnManagerModal({
  columns,
  defaultSlotMode,
  onChangeDefaultSlotMode,
  onNotify,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
}: ColumnManagerModalProps) {
  const [newName, setNewName] = useState("");
  const [newServings, setNewServings] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<number[]>([]);
  const [editingColId, setEditingColId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editServings, setEditServings] = useState("1");
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const visibleColumns = columns.filter((c) => !pendingDeleteIds.includes(c.id));
  const deletedColumns = columns.filter((c) => pendingDeleteIds.includes(c.id));
  const isSolo = visibleColumns.length === 1;

  const switchToSolo = async () => {
    if (isSolo) return;
    setBusy(true);
    setError(null);
    try {
      const primary = visibleColumns.find((c) => c.is_together) ?? visibleColumns[0];
      await onUpdate(primary.id, {
        name: primary.name === "Together" ? "My Meals" : primary.name,
        default_servings: 1,
      });
      for (const col of visibleColumns) {
        if (col.id !== primary.id) {
          await onDelete(col.id);
        }
      }
      setPendingDeleteIds([]);
      onNotify("Switched to Solo mode (1 person)");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch to Solo mode.");
    } finally {
      setBusy(false);
    }
  };

  const switchToCouple = async () => {
    if (!isSolo) return;
    setBusy(true);
    setError(null);
    try {
      const primary = visibleColumns[0];
      await onUpdate(primary.id, {
        name: primary.name === "My Meals" ? "Together" : primary.name,
        default_servings: 2,
        sort_order: 0,
      });
      await onCreate({ name: "Person 1", default_servings: 1, sort_order: 1 });
      await onCreate({ name: "Person 2", default_servings: 1, sort_order: 2 });
      onNotify("Switched to Couple / Shared mode");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch to Couple mode.");
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async () => {
    if (pendingDeleteIds.length > 0) {
      setBusy(true);
      setError(null);
      try {
        for (const id of pendingDeleteIds) {
          await onDelete(id);
        }
        onNotify(
          `Removed ${pendingDeleteIds.length} ${
            pendingDeleteIds.length === 1 ? "column" : "columns"
          }`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete column.");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    onClose();
  };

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

    const fromIndex = visibleColumns.findIndex((c) => c.id === draggedId);
    const toIndex = visibleColumns.findIndex((c) => c.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = [...visibleColumns];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setDraggedId(null);
    setDragOverId(null);
    await onReorder([...reordered.map((c) => c.id), ...pendingDeleteIds]);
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
            disabled={busy}
            onClick={() => void handleClose()}
            className="rounded-md px-2 py-1 text-sm text-hunter_green-300 hover:bg-vanilla_cream disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2">
            <span className="text-xs font-semibold text-hunter_green-200">Quick Setup</span>
            <div className="inline-flex overflow-hidden rounded-md border border-vanilla_cream-400 bg-vanilla_cream-800">
              <button
                type="button"
                disabled={busy}
                onClick={() => void switchToSolo()}
                className={`px-2.5 py-1 text-xs font-semibold transition ${
                  isSolo
                    ? "bg-hunter_green text-vanilla_cream-900"
                    : "text-hunter_green-300 hover:bg-vanilla_cream"
                }`}
              >
                Solo (1 person)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void switchToCouple()}
                className={`border-l border-vanilla_cream-400 px-2.5 py-1 text-xs font-semibold transition ${
                  !isSolo
                    ? "bg-hunter_green text-vanilla_cream-900"
                    : "text-hunter_green-300 hover:bg-vanilla_cream"
                }`}
              >
                Couple / Shared
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-blushed_brick-900 px-3 py-2 text-xs text-blushed_brick-200">
              {error}
            </div>
          )}

          {deletedColumns.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream p-2.5">
              {deletedColumns.map((col) => (
                <div
                  key={col.id}
                  className="flex items-center justify-between gap-2 text-xs text-hunter_green-200"
                >
                  <span>
                    Deleted <strong>{col.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDeleteIds((prev) => prev.filter((id) => id !== col.id))
                    }
                    className="font-semibold text-hunter_green underline hover:text-hunter_green-400"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}

          {visibleColumns.map((col) => {
            const isDragging = draggedId === col.id;
            const isDropTarget = dragOverId === col.id && draggedId !== col.id;
            const isEditing = editingColId === col.id;
            return (
              <div
                key={col.id}
                draggable={!isEditing}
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
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition ${
                  isEditing ? "" : "cursor-grab active:cursor-grabbing"
                } ${
                  isDragging
                    ? "border-sage_green bg-vanilla_cream opacity-50"
                    : isDropTarget
                      ? "border-hunter_green bg-yellow_green-900"
                      : "border-vanilla_cream-400 bg-vanilla_cream-900"
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!editName.trim()) return;
                      setBusy(true);
                      setError(null);
                      try {
                        await onUpdate(col.id, {
                          name: editName.trim(),
                          default_servings: Math.max(1, Number(editServings) || 1),
                        });
                        setEditingColId(null);
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : "Failed to update column."
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex w-full items-center gap-2"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      autoFocus
                      className="min-w-0 flex-1 rounded border border-vanilla_cream-400 bg-vanilla_cream-800 px-2 py-1 text-sm focus:border-hunter_green focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      value={editServings}
                      onChange={(e) => setEditServings(e.target.value)}
                      title="Default servings"
                      className="w-16 rounded border border-vanilla_cream-400 bg-vanilla_cream-800 px-2 py-1 text-sm focus:border-hunter_green focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !editName.trim()}
                      className="rounded bg-hunter_green px-2.5 py-1 text-xs font-semibold text-vanilla_cream-900 hover:bg-hunter_green-400 disabled:opacity-40"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingColId(null)}
                      className="rounded px-2 py-1 text-xs text-hunter_green-300 hover:bg-vanilla_cream"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="select-none text-sm font-bold text-hunter_green-400"
                        title="Drag to reorder"
                      >
                        ⋮⋮
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-hunter_green-200">
                          {col.name}
                        </span>
                        <span className="text-xs text-hunter_green-400">·</span>
                        <span className="text-xs text-hunter_green-400">
                          {col.default_servings}{" "}
                          {col.default_servings === 1 ? "person" : "people"}
                        </span>
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-1.5"
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEditingColId(col.id);
                          setEditName(col.name);
                          setEditServings(String(col.default_servings));
                        }}
                        className="rounded-md px-2 py-1 text-xs font-medium text-hunter_green hover:bg-vanilla_cream"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={visibleColumns.length <= 1 || busy}
                        onClick={() => setPendingDeleteIds((prev) => [...prev, col.id])}
                        className="rounded-md px-2 py-1 text-xs font-medium text-blushed_brick hover:bg-blushed_brick-900 disabled:opacity-40"
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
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

        <div className="mt-5 border-t border-vanilla_cream-400 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
            Default Mode for Unplanned Slots
          </p>
          <p className="mt-0.5 text-xs text-hunter_green-400">
            Applies to any breakfast, lunch, or dinner that hasn&apos;t been switched yet.
          </p>
          <div className="mt-2 inline-flex overflow-hidden rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900">
            {(
              [
                { value: "separate", label: "Separate" },
                { value: "together", label: "Together" },
                { value: "unset", label: "Flexible (Unset)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeDefaultSlotMode(opt.value)}
                className={`px-3 py-1.5 text-xs font-semibold transition ${
                  defaultSlotMode === opt.value
                    ? "bg-hunter_green text-vanilla_cream-900"
                    : "text-hunter_green-300 hover:bg-vanilla_cream"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
