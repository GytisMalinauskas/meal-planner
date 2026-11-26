import { useState } from "react";
import { PRESET_TAGS } from "../types/recipe";

interface TagSelectorProps {
  selected: string[];
  onChange: (tags: string[]) => void;
}

export default function TagSelector({ selected, onChange }: TagSelectorProps) {
  const [customTag, setCustomTag] = useState("");

  const toggleTag = (tag: string) => {
    const normalized = tag.trim().toLowerCase();
    if (!normalized) return;
    if (selected.includes(normalized)) {
      onChange(selected.filter((t) => t !== normalized));
    } else {
      onChange([...selected, normalized]);
    }
  };

  const addCustomTag = () => {
    const normalized = customTag.trim().toLowerCase();
    if (normalized && !selected.includes(normalized)) {
      onChange([...selected, normalized]);
    }
    setCustomTag("");
  };

  const customOnly = selected.filter(
    (t) => !(PRESET_TAGS as readonly string[]).includes(t)
  );

  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide text-hunter_green-300">
        Flags / Tags (optional)
      </label>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESET_TAGS.map((tag) => {
          const active = selected.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? "bg-hunter_green text-vanilla_cream-900"
                  : "border border-vanilla_cream-400 bg-vanilla_cream-900 text-hunter_green-200 hover:bg-vanilla_cream"
              }`}
            >
              {tag}
            </button>
          );
        })}
        {customOnly.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => toggleTag(tag)}
            className="rounded-full bg-sage_green px-2.5 py-1 text-xs font-medium text-vanilla_cream-900"
            title="Click to remove"
          >
            {tag} ×
          </button>
        ))}
      </div>

      <div className="mt-2 flex gap-2">
        <input
          type="text"
          value={customTag}
          onChange={(e) => setCustomTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustomTag();
            }
          }}
          placeholder="Add custom tag (e.g. vegan, quick)..."
          className="flex-1 rounded-lg border border-vanilla_cream-400 bg-vanilla_cream-900 px-3 py-1.5 text-sm focus:border-hunter_green focus:outline-none"
        />
        <button
          type="button"
          onClick={addCustomTag}
          className="rounded-lg border border-hunter_green px-3 py-1.5 text-xs font-medium text-hunter_green hover:bg-hunter_green-900"
        >
          Add Tag
        </button>
      </div>
    </div>
  );
}
