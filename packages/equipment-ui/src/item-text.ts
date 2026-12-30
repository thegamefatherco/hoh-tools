import { attributeById, rarityById } from "@hoh-tools/equipment/data";
import type { OwnedItem, OwnedSub } from "@hoh-tools/equipment/model";
import { mainValue, subValue } from "@hoh-tools/equipment/stats";
import type { StatMode } from "@hoh-tools/equipment/stats";

import { formatStat } from "./format.ts";

const attributeValue = (attr: string, value: number): string => {
  const attribute = attributeById(attr);
  return attribute === undefined
    ? String(value)
    : formatStat(attribute.stat, attribute.calc, value);
};

/** "Lv 1", or "Lv 1 → 16" when the item is shown levelled to max. */
export const levelText = (item: OwnedItem, mode: StatMode): string => {
  const max = rarityById(item.rarity)?.maxLevel ?? item.level;
  return mode === "potential" && item.level < max
    ? `Lv ${item.level} → ${max}`
    : `Lv ${item.level}`;
};

/** "+1%", or "+1% → +9%" when the item is shown levelled to max. */
export const mainText = (item: OwnedItem, mode: StatMode): string => {
  const now = attributeValue(item.main, mainValue(item, "current"));
  const shown = attributeValue(item.main, mainValue(item, mode));
  return now === shown ? now : `${now} → ${shown}`;
};

/** True when the sub's value is the game's estimate rather than a real roll. */
export const isEstimated = (sub: OwnedSub, mode: StatMode): boolean =>
  !sub.unlocked && mode === "potential";

/** "+5%" for a real roll, "est. +5.6%" for an estimate, null while its value is unknown. */
export const subText = (sub: OwnedSub, mode: StatMode): string | null => {
  const estimated = isEstimated(sub, mode);
  if (!sub.unlocked && !estimated) {
    return null;
  }
  const value = attributeValue(sub.attr, subValue(sub, mode));
  return estimated ? `est. ${value}` : value;
};
