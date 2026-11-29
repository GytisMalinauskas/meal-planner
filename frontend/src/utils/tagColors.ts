const TAG_BADGE_MAP: Record<string, string> = {
  breakfast: "bg-yellow_green-800 text-yellow_green-100",
  lunch: "bg-sage_green-800 text-sage_green-100",
  dinner: "bg-hunter_green-800 text-hunter_green-100",
  dessert: "bg-blushed_brick-800 text-blushed_brick-100",
  snack: "bg-vanilla_cream-400 text-vanilla_cream-100",
  other: "bg-vanilla_cream text-hunter_green-200",
};

const TAG_PALETTE = [
  "bg-yellow_green-800 text-yellow_green-100",
  "bg-sage_green-800 text-sage_green-100",
  "bg-hunter_green-800 text-hunter_green-100",
  "bg-blushed_brick-800 text-blushed_brick-100",
  "bg-vanilla_cream-400 text-vanilla_cream-100",
];

/**
 * Return Tailwind badge color classes for a recipe tag using the app theme palette.
 */
export function getTagBadgeClass(tag: string): string {
  const key = tag.trim().toLowerCase();
  if (TAG_BADGE_MAP[key]) return TAG_BADGE_MAP[key];
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return TAG_PALETTE[hash % TAG_PALETTE.length];
}
