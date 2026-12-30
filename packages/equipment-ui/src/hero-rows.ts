/** The heroes table's rows: what each hero wears now against the best they could. */
import { currentBuild } from "@hoh-tools/equipment/builds";
import type { Build } from "@hoh-tools/equipment/builds";
import { heroById, heroName, heroWeights } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { HeroPlan } from "@hoh-tools/equipment/relevance";
import { buildFit, buildScore } from "@hoh-tools/equipment/score";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { FALLBACK_MODE, heroTier } from "@hoh-tools/equipment/strength";

const PERCENT = 100;

export interface HeroRow {
  best: Build | undefined;
  classId: string;
  color: string;
  currentFit: number;
  hero: OwnedHero;
  /** Undefined for heroes the game has no recommendation for. */
  plan: HeroPlan | undefined;
  rated: boolean;
  /** Letter in the game's campaign list. */
  tier: string;
  unitType: string;
  /** Pieces the hero wears now. */
  worn: number;
}

/** Heroes in use (wearing gear) first, then the ones with most to gain. */
const byGain = (left: HeroRow, right: HeroRow): number =>
  Number(right.rated) - Number(left.rated) ||
  Number(right.worn > 0) - Number(left.worn > 0) ||
  (right.best?.gain ?? 0) - (left.best?.gain ?? 0) ||
  heroName(left.hero.id).localeCompare(heroName(right.hero.id));

export const heroRows = ({
  builds,
  heroes,
  items,
  mode,
  plans,
}: {
  builds: Readonly<Record<string, readonly Build[]>>;
  heroes: readonly OwnedHero[];
  items: readonly OwnedItem[];
  mode: StatMode;
  plans: Readonly<Record<string, HeroPlan>>;
}): HeroRow[] =>
  heroes
    .map((hero): HeroRow => {
      const def = heroById(hero.id);
      const weights = heroWeights(hero);
      const worn = currentBuild(hero.id, items);
      return {
        best: builds[hero.id]?.[0],
        classId: def?.class ?? "",
        color: def?.color ?? "",
        currentFit: buildFit(buildScore(worn, weights, mode), weights),
        hero,
        plan: plans[hero.id],
        rated: Object.keys(weights).length > 0,
        tier: heroTier(hero, FALLBACK_MODE),
        unitType: def?.unitType ?? "",
        worn: worn.length,
      };
    })
    .toSorted(byGain);

/** The values the heroes can be filtered by, by column id. */
export const HERO_VALUES = {
  class: ({ classId }: HeroRow): string => classId,
  color: ({ color }: HeroRow): string => color,
  gear: ({ worn }: HeroRow): string => (worn > 0 ? "worn" : "none"),
  plan: ({ plan }: HeroRow): string => plan ?? "",
  tier: ({ tier }: HeroRow): string => tier,
  unitType: ({ unitType }: HeroRow): string => unitType,
  upgrade: ({ best }: HeroRow): string =>
    best !== undefined && best.gain > 0 ? "yes" : "no",
} as const;

/** Fit in percent, as shown; heroes without gear or rating have 0. */
export const heroFit = ({ currentFit, rated, worn }: HeroRow): number =>
  rated && worn > 0 ? currentFit * PERCENT : 0;

export const heroGain = ({ best }: HeroRow): number =>
  Math.max(0, best?.gain ?? 0);
