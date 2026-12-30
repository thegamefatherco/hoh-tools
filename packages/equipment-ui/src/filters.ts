import {
  className,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { HeroPlan } from "@hoh-tools/equipment/relevance";
import type { ItemReview, LevellingAdvice } from "@hoh-tools/equipment/review";

/** Toggles `value` in a multi-select. */
export const toggle = <T>(selected: readonly T[], value: T): T[] =>
  selected.includes(value)
    ? selected.filter((entry) => entry !== value)
    : [...selected, value];

/** Name, class and colour, so "red healer" finds red healers. */
export const heroSearchText = (heroId: string): string => {
  const def = heroById(heroId);
  return `${heroName(heroId)} ${className(def?.class ?? "")} ${colorName(def?.color ?? "")}`;
};

export interface LevellingFilters {
  /** The hero to level items for, or null for any. */
  heroId: string | null;
  /** Items for heroes in use, for later, or both. */
  plan: "all" | HeroPlan;
}

export const NO_LEVELLING_FILTERS: LevellingFilters = {
  heroId: null,
  plan: "all",
};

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
    return worthLevelling.length > 0 ? [{ ...review, worthLevelling }] : [];
  });
