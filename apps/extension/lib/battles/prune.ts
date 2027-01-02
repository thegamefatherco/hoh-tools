import type { BattleSummary } from "@hoh-tools/battle-log/record";

/** What to let go of when the battle log gets too large. */

export interface StoredSummary extends BattleSummary {
  /** About how many bytes its details take. */
  size: number;
}

export const MAX_BYTES = 100_000_000;
export const MAX_BATTLES = 5000;

/**
 * The oldest battles lose their details first, which take nearly all the space, and stay in the
 * list. Only when there are too many do they leave it. Pinned ones are never touched.
 */
export const pruneBattles = (
  stored: readonly StoredSummary[],
  maxBytes = MAX_BYTES,
  maxBattles = MAX_BATTLES
): { emptied: StoredSummary[]; removed: StoredSummary[] } => {
  let bytes = stored.reduce((sum, { size }) => sum + size, 0);
  let excess = stored.length - maxBattles;
  const emptied: StoredSummary[] = [];
  const removed: StoredSummary[] = [];
  if (bytes <= maxBytes && excess <= 0) {
    return { emptied, removed };
  }
  const oldest = stored
    .filter(({ isPinned }) => isPinned !== true)
    .toSorted((left, right) => left.at - right.at);
  for (const summary of oldest) {
    if (excess > 0) {
      removed.push(summary);
      excess -= 1;
      bytes -= summary.size;
    } else if (bytes > maxBytes && summary.size > 0) {
      emptied.push(summary);
      bytes -= summary.size;
    }
  }
  return { emptied, removed };
};
