/**
 * What an item adds to a hero's unit stats, in game units (Attack points, 0.05 = 5%, seconds).
 */
import { GROUPS, attributeById, groupOf, rarityById, setById } from "./data.ts";
import type { Calc } from "./data.ts";
import type { OwnedItem, OwnedSub } from "./model.ts";

/**
 * "current": the item as it is now. "potential": the main attribute at the rarity's max level
 * and every locked sub at one average roll (unlocked subs keep their roll).
 */
export type StatMode = "current" | "potential";

export interface Contribution {
  /** Attribute id, or null for a set bonus. */
  attr: string | null;
  calc: Calc;
  source: "main" | "sub" | "set";
  stat: string;
  value: number;
}

const requireAttribute = (id: string) => {
  const attribute = attributeById(id);
  if (attribute === undefined) {
    throw new Error(`Unknown stat attribute ${id}`);
  }
  return attribute;
};

/** Main attribute value: `progression[level - 1]`, at the max level in potential mode. */
export const mainValue = (item: OwnedItem, mode: StatMode): number => {
  const rarity = rarityById(item.rarity);
  const values = rarity?.main[item.main];
  if (rarity === undefined || values === undefined) {
    return 0;
  }
  const level = mode === "potential" ? rarity.maxLevel : item.level;
  return values[Math.min(Math.max(level, 1), values.length) - 1] ?? 0;
};

/** Sub value: `rolled × max` once unlocked; a locked sub is 0, or its potential in potential mode. */
export const subValue = (sub: OwnedSub, mode: StatMode): number => {
  const attribute = requireAttribute(sub.attr);
  if (sub.unlocked) {
    return sub.rolled * (attribute.subMax ?? 0);
  }
  return mode === "potential" ? (attribute.potential ?? 0) : 0;
};

/** Main and sub contributions of one item; locked subs are left out in current mode. */
export const itemContributions = (
  item: OwnedItem,
  mode: StatMode
): Contribution[] => {
  const main = requireAttribute(item.main);
  const out: Contribution[] = [
    {
      attr: main.id,
      calc: main.calc,
      source: "main",
      stat: main.stat,
      value: mainValue(item, mode),
    },
  ];
  for (const sub of item.subs) {
    if (sub.unlocked || mode === "potential") {
      const attribute = requireAttribute(sub.attr);
      out.push({
        attr: attribute.id,
        calc: attribute.calc,
        source: "sub",
        stat: attribute.stat,
        value: subValue(sub, mode),
      });
    }
  }
  return out;
};

/**
 * Sets whose bonus is active: a set counts only when every slot of its group holds an item of it
 * (Armament = Hand + Garment, Adornment = Hat + Neck + Ring).
 */
export const activeSets = (items: readonly OwnedItem[]): string[] => {
  const active: string[] = [];
  for (const [group, slots] of GROUPS) {
    const worn = slots.map((slot) => items.find((item) => item.slot === slot));
    const [first] = worn;
    if (
      first !== undefined &&
      worn.every((item) => item?.set === first.set) &&
      setById(first.set)?.group === group
    ) {
      active.push(first.set);
    }
  }
  return active;
};

export const setContributions = (setId: string): Contribution[] =>
  (setById(setId)?.bonuses ?? []).map((bonus) => ({
    attr: null,
    calc: bonus.calc,
    source: "set",
    stat: bonus.stat,
    value: bonus.value,
  }));

export interface StatTotal {
  calc: Calc;
  stat: string;
  value: number;
}

/** Everything a set of worn items adds, set bonuses included, summed per stat and calc. */
export const buildStats = (
  items: readonly OwnedItem[],
  mode: StatMode
): StatTotal[] => {
  const contributions = [
    ...items.flatMap((item) => itemContributions(item, mode)),
    ...activeSets(items).flatMap(setContributions),
  ];
  const totals = new Map<string, StatTotal>();
  for (const { calc, stat, value } of contributions) {
    const key = `${stat}:${calc}`;
    const total = totals.get(key) ?? { calc, stat, value: 0 };
    total.value += value;
    totals.set(key, total);
  }
  return [...totals.values()].toSorted(
    (left, right) =>
      left.stat.localeCompare(right.stat) || left.calc.localeCompare(right.calc)
  );
};

/** True when the item is in a slot of the given group. */
export const inGroup = (item: OwnedItem, group: string): boolean =>
  groupOf(item.slot) === group;
