import {
  className,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { HeroPlan } from "@hoh-tools/equipment/relevance";
import type { ItemReview, LevellingAdvice } from "@hoh-tools/equipment/review";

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
export type LevelRange = "all" | "first" | "levelled";

/** What every list of items can be filtered by. */
export interface BasicItemFilters {
  rarities: readonly number[];
  sets: readonly string[];
  slots: readonly string[];
}

/** The inventory's filters. */
export interface ItemFilters extends BasicItemFilters {
  ownership: Ownership;
  verdict: Verdict;
}

export interface SellFilters extends BasicItemFilters {
  level: LevelRange;
}

export interface LevellingFilters extends BasicItemFilters {
  /** The hero to level items for, or null for any. */
  heroId: string | null;
  ownership: Ownership;
  /** Items for heroes in use, for later, or both. */
  plan: "all" | HeroPlan;
}

const NO_BASIC_FILTERS: BasicItemFilters = {
  rarities: [],
  sets: [],
  slots: [],
};

export const NO_ITEM_FILTERS: ItemFilters = {
  ...NO_BASIC_FILTERS,
  ownership: "all",
  verdict: "all",
};

export const NO_SELL_FILTERS: SellFilters = {
  ...NO_BASIC_FILTERS,
  level: "all",
};

export const NO_LEVELLING_FILTERS: LevellingFilters = {
  ...NO_BASIC_FILTERS,
  heroId: null,
  ownership: "all",
  plan: "all",
};

const matchesBasics = (item: OwnedItem, filters: BasicItemFilters): boolean =>
  allows(filters.slots, item.slot) &&
  allows(filters.sets, item.set) &&
  allows(filters.rarities, item.rarity);

const matchesOwnership = (item: OwnedItem, ownership: Ownership): boolean =>
  ownership === "all" || (ownership === "equipped") === (item.heroId !== null);

const matchesLevel = (item: OwnedItem, level: LevelRange): boolean =>
  level === "all" || (level === "levelled") === item.level > 1;

export const matchesItem = (
  { item, verdict }: ItemReview,
  filters: ItemFilters
): boolean =>
  matchesBasics(item, filters) &&
  matchesOwnership(item, filters.ownership) &&
  (filters.verdict === "all" || verdict === filters.verdict);

export const matchesSell = (
  { item }: ItemReview,
  filters: SellFilters
): boolean => matchesBasics(item, filters) && matchesLevel(item, filters.level);

const matchesAdvice = (
  { heroId, plan }: LevellingAdvice,
  filters: LevellingFilters
): boolean =>
  (filters.heroId === null || heroId === filters.heroId) &&
  (filters.plan === "all" || plan === filters.plan);

/** The items to level for the heroes the filters let through, with only those heroes' advice. */
export const filterLevelling = (
  reviews: readonly ItemReview[],
  filters: LevellingFilters
): ItemReview[] =>
  reviews.flatMap((review) => {
    const worthLevelling = review.worthLevelling.filter((advice) =>
      matchesAdvice(advice, filters)
    );
    return worthLevelling.length > 0 &&
      matchesBasics(review.item, filters) &&
      matchesOwnership(review.item, filters.ownership)
      ? [{ ...review, worthLevelling }]
      : [];
  });
