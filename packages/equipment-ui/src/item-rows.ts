/** What the item tables show, sort and filter by. */
import {
  attributeName,
  heroName,
  itemName,
  maxLevel,
  rarityName,
  setName,
  slotName,
} from "@hoh-tools/equipment/data";
import type { ItemReview } from "@hoh-tools/equipment/review";

import { levellingGain } from "./levelling-model.ts";
import { matchesSearch } from "./team-model.ts";

const PERCENT = 100;

const yesNo = (value: boolean): string => (value ? "yes" : "no");

/** Name, set, slot, rarity, stats and heroes, so "legendary crit ring" finds one. */
export const itemSearchText = ({ bestHeroId, item }: ItemReview): string =>
  [
    itemName(item.set, item.slot),
    setName(item.set),
    slotName(item.slot),
    rarityName(item.rarity),
    attributeName(item.main),
    ...item.subs.map(({ attr }) => attributeName(attr)),
    ...[item.heroId, bestHeroId].flatMap((id) =>
      id === null ? [] : [heroName(id)]
    ),
  ].join(" ");

/** The values items can be filtered by, by column id. */
export const ITEM_VALUES = {
  bestHero: ({ bestHeroId }: ItemReview): string => bestHeroId ?? "",
  goodFit: ({ thumbsUp }: ItemReview): string => yesNo(thumbsUp),
  levelRange: ({ item }: ItemReview): string =>
    item.level > 1 ? "levelled" : "first",
  locked: ({ reasons }: ItemReview): string =>
    yesNo(reasons.includes("locked")),
  main: ({ item }: ItemReview): string => item.main,
  owner: ({ item }: ItemReview): string =>
    item.heroId === null ? "free" : "worn",
  rarity: ({ item }: ItemReview): string => String(item.rarity),
  reasons: ({ reasons }: ItemReview): string[] => reasons,
  slot: ({ item }: ItemReview): string => item.slot,
  subs: ({ item }: ItemReview): string[] => item.subs.map(({ attr }) => attr),
  verdict: ({ verdict }: ItemReview): string => verdict,
} as const;

/** Fit for the hero it suits best, in percent. */
export const itemFit = ({ fit }: ItemReview): number => fit * PERCENT;

/** Fit at max level for the first hero it is worth levelling for, in percent. */
export const fitAtMax = ({ worthLevelling }: ItemReview): number =>
  (worthLevelling[0]?.potentialFit ?? 0) * PERCENT;

/** Percentage points that hero gains over what they wear now. */
export const gainAtMax = (review: ItemReview): number =>
  levellingGain(review) * PERCENT;

export const levelsToMax = ({ item }: ItemReview): number =>
  Math.max(0, maxLevel(item.rarity) - item.level);

interface ValueRow {
  getValue: (columnId: string) => unknown;
}

const valuesIn = (row: ValueRow, columnId: string): unknown[] => {
  const values = row.getValue(columnId);
  return Array.isArray(values) ? values : [];
};

/** Every chosen value is there: an item with both crit chance and crit damage. */
export const hasAll = (
  row: ValueRow,
  columnId: string,
  chosen: readonly string[]
): boolean => {
  const values = valuesIn(row, columnId);
  return chosen.every((value) => values.includes(value));
};

/** At least one chosen value is there. */
export const hasAny = (
  row: ValueRow,
  columnId: string,
  chosen: readonly string[]
): boolean => {
  const values = valuesIn(row, columnId);
  return chosen.some((value) => values.includes(value));
};

/** Every word of the search is in the column's text. */
export const matchesText = (
  row: ValueRow,
  columnId: string,
  query: string
): boolean => matchesSearch(String(row.getValue(columnId)), query);
