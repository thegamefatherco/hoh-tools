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
