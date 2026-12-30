/** The best gear for one hero on their own, for any battle or for a chosen one. */
import type { Battle } from "@hoh-tools/battles/data";
import { encounterProfile } from "@hoh-tools/battles/tuning";
import type { Factor } from "@hoh-tools/battles/tuning";
import { recommendBuilds } from "@hoh-tools/equipment/builds";
import type { Build } from "@hoh-tools/equipment/builds";
import { heroWeights } from "@hoh-tools/equipment/data";
import type { Weights } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { teamPool } from "@hoh-tools/equipment/team";

import {
  applyStatLevels,
  isRecord,
  NO_STAT_LEVELS,
} from "./stat-priorities.ts";
import type { StatLevels } from "./stat-priorities.ts";
import {
  allowedIn,
  DEFAULT_PRIORITY,
  NO_BATTLE,
  parseBattleChoice,
  parseFlag,
  setupBattle,
  tuneHero,
} from "./team-model.ts";
import type { BattleChoice, TunedHero } from "./team-model.ts";

export interface HeroSetup extends BattleChoice {
  /** Use items other heroes wear; otherwise only free ones and the hero's own. */
  allowTaking: boolean;
  /** The lane of a two-lane battle, or null for the first one that takes the hero. */
  lane: number | null;
}

export const EMPTY_HERO_SETUP: HeroSetup = {
  ...NO_BATTLE,
  allowTaking: true,
  lane: null,
};

/** A saved setup, with anything unknown or malformed replaced by the defaults. */
export const parseHeroSetup = (value: unknown): HeroSetup =>
  isRecord(value)
    ? {
        ...parseBattleChoice(value),
        allowTaking: parseFlag(value.allowTaking, EMPTY_HERO_SETUP.allowTaking),
        lane: typeof value.lane === "number" ? value.lane : null,
      }
    : EMPTY_HERO_SETUP;

/** The battle a hero is optimized for, as seen from their lane. */
export interface HeroEncounter {
  battle: Battle;
  factors: Factor[];
  /** Whether some slot of the lane takes the hero. */
  isAllowed: boolean;
  lane: number;
  matchup: TunedHero["matchup"];
}

export interface HeroOptimization {
  /** Best first. */
  builds: Build[];
  /** Null when optimizing for any battle. */
  encounter: HeroEncounter | null;
  weights: Weights;
}

const lanesFor = (heroId: string, battle: Battle): number[] =>
  battle.lanes
    .filter((lane) =>
      lane.slots.some((slot) => allowedIn(heroId, battle, slot))
    )
    .map((lane) => lane.index);

/** The lane of the setup when the battle has it, else the first one that takes the hero. */
const laneFor = (
  lane: number | null,
  battle: Battle,
  allowed: readonly number[]
): number =>
  battle.lanes.some((entry) => entry.index === lane) && lane !== null
    ? lane
    : (allowed[0] ?? battle.lanes[0]?.index ?? 0);

const encounterFor = (
  hero: OwnedHero,
  setup: HeroSetup,
  levels: StatLevels
): { encounter: HeroEncounter | null; weights: Weights } => {
  const battle = setupBattle(setup);
  if (battle === undefined) {
    return {
      encounter: null,
      weights: applyStatLevels(heroWeights(hero), levels),
    };
  }
  const allowed = lanesFor(hero.id, battle);
  const lane = laneFor(setup.lane, battle, allowed);
  const { factors, matchup, weights } = tuneHero(
    hero,
    encounterProfile(battle, lane),
    new Set(setup.disabled),
    levels
  );
  return {
    encounter: {
      battle,
      factors,
      isAllowed: allowed.includes(lane),
      lane,
      matchup,
    },
    weights,
  };
};

/** The hero's best builds under the setup. Other heroes' needs are not looked at. */
export const optimizeHero = (
  hero: OwnedHero,
  items: readonly OwnedItem[],
  {
    levels = NO_STAT_LEVELS,
    mode,
    setup,
  }: { levels?: StatLevels; mode: StatMode; setup: HeroSetup }
): HeroOptimization => {
  const { encounter, weights } = encounterFor(hero, setup, levels);
  const pool = teamPool(
    [{ hero, priority: DEFAULT_PRIORITY, weights }],
    items,
    setup.allowTaking
  );
  return {
    builds: recommendBuilds(hero, pool, { mode, weights }),
    encounter,
    weights,
  };
};
