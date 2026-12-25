import {
  className,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { ItemReview } from "@hoh-tools/equipment/review";

import { matchesSearch } from "./team-model.ts";

/** An empty selection means "any". */
const allows = <T>(selected: readonly T[], value: T): boolean =>
  selected.length === 0 || selected.includes(value);

/** Toggles `value` in a multi-select. */
export const toggle = <T>(selected: readonly T[], value: T): T[] =>
  selected.includes(value)
    ? selected.filter((entry) => entry !== value)
    : [...selected, value];

export interface HeroFilters {
  classes: readonly string[];
  colors: readonly string[];
  /** Every word must appear in the hero's name, class or colour (case-insensitive). */
  query: string;
}

export const NO_HERO_FILTERS: HeroFilters = {
  classes: [],
  colors: [],
  query: "",
};

/** Name, class and colour, so "red healer" finds red healers. */
export const heroSearchText = (heroId: string): string => {
  const def = heroById(heroId);
  return `${heroName(heroId)} ${className(def?.class ?? "")} ${colorName(def?.color ?? "")}`;
};

export const matchesHero = (heroId: string, filters: HeroFilters): boolean => {
  const def = heroById(heroId);
  return (
    allows(filters.classes, def?.class ?? "") &&
    allows(filters.colors, def?.color ?? "") &&
    matchesSearch(heroSearchText(heroId), filters.query)
  );
};

export type Ownership = "all" | "equipped" | "free";
export type Verdict = "all" | "keeper" | "sell";

export interface ItemFilters {
  ownership: Ownership;
  rarities: readonly number[];
  sets: readonly string[];
  slots: readonly string[];
  verdict: Verdict;
}

export const NO_ITEM_FILTERS: ItemFilters = {
  ownership: "all",
  rarities: [],
  sets: [],
  slots: [],
  verdict: "all",
};

export const matchesItem = (
  review: ItemReview,
  filters: ItemFilters
): boolean => {
  const { item } = review;
  if (
    !(
      allows(filters.slots, item.slot) &&
      allows(filters.sets, item.set) &&
      allows(filters.rarities, item.rarity)
    )
  ) {
    return false;
  }
  if (filters.ownership === "equipped" && item.heroId === null) {
    return false;
  }
  if (filters.ownership === "free" && item.heroId !== null) {
    return false;
  }
  return filters.verdict === "all" || review.verdict === filters.verdict;
};
