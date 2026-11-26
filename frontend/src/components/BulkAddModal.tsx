import { useState } from "react";
import type { RecipeBulkPayload } from "../types/recipe";
import TagSelector from "./TagSelector";

interface BulkAddModalProps {
  onClose: () => void;
  onSave: (payload: RecipeBulkPayload) => Promise<void>;
}

export default function BulkAddModal({ onClose, onSave }: BulkAddModalProps) {
  const [rawTitles, setRawTitles] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [baseServings, setBaseServings] = useState("2");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const titles = rawTitles
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (titles.length === 0) {
      setError("Enter at least one recipe title (one per line).");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        titles,
        tags,
        base_servings: Math.max(1, Number(baseServings) || 2),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to bulk-add recipes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-hunter_green-100/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-vanilla_cream-400 pb-3">
          <h2 className="text-lg font-bold text-hunter_green-200">Quick Bulk Add Recipes</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-hunter_green-300 hover:bg-vanilla_cream"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg bg-blushed_brick-900 px-3 py-2 text-sm text-blushed_brick-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
              Recipe Titles (one per line)
            </label>
            <textarea
              rows={6}
              value={rawTitles}
              onChange={(e) => setRawTitles(e.target.value)}
              placeholder={"Chicken Soup\nSweet Pancakes\nBeef Stir-Fry"}
              className="mt-1 w-full rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
              Default Servings
            </label>
            <input
              type="number"
              min={1}
              value={baseServings}
              onChange={(e) => setBaseServings(e.target.value)}
              className="mt-1 w-32 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-2 text-sm focus:border-hunter_green focus:outline-none"
            />
          </div>

          <TagSelector selected={tags} onChange={setTags} />

          <div className="flex justify-end gap-2 border-t border-vanilla_cream-400 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-vanilla_cream-400 px-4 py-2 text-sm font-medium text-hunter_green-300 hover:bg-vanilla_cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sage_green px-4 py-2 text-sm font-semibold text-vanilla_cream-900 hover:bg-sage_green-400 disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add All"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
