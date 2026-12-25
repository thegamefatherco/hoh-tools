const CATEGORY_COLORS: Readonly<Record<string, string>> = {
  barracks: "var(--city-barracks)",
  coins: "var(--city-coins)",
  food: "var(--city-food)",
  goods: "var(--city-goods)",
};

/** Stable colours for city-specific resources (dirham, papyrus, …). */
const EXTRA_COLORS = [
  "#4a86a8",
  "#c07a2c",
  "#3b9c8c",
  "#9a6fb0",
  "#7c8f2e",
  "#c4566b",
  "#5a7bd0",
  "#a3772f",
];
const HASH_MULTIPLIER = 31;

const hashOf = (text: string): number => {
  let hash = 0;
  for (const char of text) {
    hash =
      (hash * HASH_MULTIPLIER + (char.codePointAt(0) ?? 0)) % 2_147_483_647;
  }
  return hash;
};

export const categoryColor = (category: string): string =>
  CATEGORY_COLORS[category] ??
  EXTRA_COLORS[hashOf(category) % EXTRA_COLORS.length];

/** A building's tile colour: its first boosted resource, culture pink, or plain grey. */
export const itemFill = (item: {
  culture: readonly [number, number] | null;
  terms: readonly { category: string }[];
}): string => {
  const [firstTerm] = item.terms;
  if (firstTerm) {
    return categoryColor(firstTerm.category);
  }
  return item.culture ? "var(--city-culture)" : "var(--city-plain)";
};
