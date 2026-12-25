import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";

/** Why nothing can be sold right now, or null when selling is fine. */
export const sellBlocker = (
  review: InventoryReview,
  locked?: readonly string[]
): string | null => {
  if (locked === undefined) {
    return "Reload the game once so your locked items can be read. Until then, nothing can be sold from here.";
  }
  // Without a hero to compare with, every free item would pass for a sell candidate.
  return Object.keys(review.builds).length === 0
    ? "No hero to compare your items with, so nothing can be sold from here."
    : null;
};

/** Free, unlocked sell candidates, worst fit first. */
export const sellCandidates = (review: InventoryReview): ItemReview[] =>
  review.items
    .filter(
      ({ item, reasons, verdict }) =>
        verdict === "sell" &&
        item.heroId === null &&
        !reasons.includes("locked")
    )
    .toSorted((left, right) => left.fit - right.fit);

/** The chosen items that are still candidates. */
export const stillSellable = (
  chosen: ReadonlySet<string>,
  candidates: readonly ItemReview[]
): ItemReview[] => candidates.filter(({ item }) => chosen.has(item.id));

export interface SaleSummary {
  embers: number;
  legendary: number;
  /** Items above level 1. */
  levelled: number;
}

const LEGENDARY = 5;

export const summarizeSale = (reviews: readonly ItemReview[]): SaleSummary => {
  const summary: SaleSummary = { embers: 0, legendary: 0, levelled: 0 };
  for (const { item, sellEmbers } of reviews) {
    summary.embers += sellEmbers;
    summary.legendary += item.rarity === LEGENDARY ? 1 : 0;
    summary.levelled += item.level > 1 ? 1 : 0;
  }
  return summary;
};
