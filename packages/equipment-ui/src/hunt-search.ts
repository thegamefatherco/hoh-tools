/**
 * Plans a team for every battle of a Treasure Hunt tier at once, so that no hero fights again
 * before its rest is over and the hard battles get the strong heroes. No React here, so it can
 * be tested.
 *
 * The plan to find has the highest
 *
 *   Σ demand × log(team strength × 0.85 per missing role)
 *
 * The logarithm makes the last bit of strength worth most where a team is weak, so strength
 * spreads over the battles in proportion to what they demand. The search fills the battles in
 * order, then improves the plan by simulated annealing. Random numbers are seeded: the same
 * heroes always get the same plan. The result is the best plan found, not a proven best.
 */
import type { HuntTier } from "@hoh-tools/battles/data";
import { heroById } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { heroTier } from "@hoh-tools/equipment/strength";

import {
  WHOLE_TIER,
  heroFreeFrom,
  heroValues,
  huntBattles,
  restGap,
} from "./hunt-model.ts";
import type { HuntBattle, HuntStart } from "./hunt-model.ts";
import { ROLES } from "./team-search.ts";

/** A team's strength is multiplied by this for each role it lacks. A judgement. */
export const MISSING_ROLE_FACTOR = 0.85;
/** Moves tried by default. */
export const SEARCH_MOVES = 4_000_000;
/** Moves between two chances to pause. */
const MOVES_PER_STEP = 2000;
/** How much worse a move may be and still be taken now and then: at the start and the end. */
const HOT = 0.05;
const COLD = 0.0002;
/** Stands in for the strength of an empty team, whose logarithm is not finite. */
const NO_STRENGTH = 1e-3;
const EMPTY = -1;
const EPSILON = 1e-9;
/** Shares of the moves that replace one hero and that swap two; the rest trade schedules. */
const REPLACE_SHARE = 0.4;
const SWAP_SHARE = 0.4;
const TREASURE_HUNT_MODE = "ATH";

export interface PlannedHero {
  hero: OwnedHero;
  /** The game's Treasure Hunt tier. */
  tier: string;
}

export interface PlannedBattle extends HuntBattle {
  /** Slots no rested hero was left for. */
  emptySlots: number;
  heroes: PlannedHero[];
  /** Labels of the `ROLES` nobody in the team has. */
  missingRoles: string[];
  /** Sum of the heroes' strengths in this battle. */
  strength: number;
}

export interface HuntPlan {
  battles: PlannedBattle[];
  emptySlots: number;
  score: number;
}

export interface HuntSearchState {
  /** The best plan so far. */
  plan: () => HuntPlan;
  /** Share of the work done, in [0, 1]. */
  progress: number;
}

export interface HuntSearchInput {
  heroes: readonly OwnedHero[];
  items: readonly OwnedItem[];
  moves?: number;
  start?: HuntStart;
  tier: HuntTier;
}

const RANDOM_MODULUS = 2_147_483_647;
const RANDOM_FACTOR = 48_271;

/** Seeded random numbers in [0, 1) (Park–Miller). */
const seededRandom = (): (() => number) => {
  let state = 1;
  return () => {
    state = (state * RANDOM_FACTOR) % RANDOM_MODULUS;
    return state / RANDOM_MODULUS;
  };
};

const roleOf = (heroId: string): number =>
  ROLES.findIndex((role) =>
    role.classes.includes(heroById(heroId)?.class ?? "")
  );

const sumOf = (values: readonly number[]): number => {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
};

/** A team by hero index, `EMPTY` where a slot has nobody. */
type Team = number[];

/** What a team is worth in a battle. `at` counts from the first planned battle. */
interface Scorer {
  missingRoles: (team: Team) => number[];
  score: (team: Team, at: number) => number;
  strength: (team: Team, at: number) => number;
}

const createScorer = (
  battles: readonly HuntBattle[],
  values: readonly (readonly number[])[],
  roles: readonly number[]
): Scorer => {
  const missingRoles = (team: Team): number[] =>
    [...ROLES.keys()].filter(
      (role) => !team.some((hero) => hero !== EMPTY && roles[hero] === role)
    );
  const strength = (team: Team, at: number): number => {
    let total = 0;
    for (const hero of team) {
      if (hero !== EMPTY) {
        total += values[hero][at];
      }
    }
    return total;
  };
  const penalty = Math.log(MISSING_ROLE_FACTOR);
  return {
    missingRoles,
    score: (team, at) => {
      let missing = 0;
      for (let role = 0; role < ROLES.length; role += 1) {
        missing += team.some((hero) => hero !== EMPTY && roles[hero] === role)
          ? 0
          : 1;
      }
      return (
        battles[at].demand *
        (Math.log(strength(team, at) + NO_STRENGTH) + missing * penalty)
      );
    },
    strength,
  };
};

/** An index a search found, or the fallback for its -1. */
const orElse = (index: number, fallback: number): number =>
  index === -1 ? fallback : index;

/** The teams, and which battles each hero is in. */
class Schedule {
  readonly teams: Team[];
  /** First battle each hero may fight in. */
  private readonly freeFrom: readonly number[];
  private readonly gap: number;
  /** `uses[hero][battle]` is 1 when the hero fights in it. */
  private readonly uses: Uint8Array[];

  constructor(teams: Team[], freeFrom: readonly number[], gap: number) {
    this.teams = teams;
    this.freeFrom = freeFrom;
    this.gap = gap;
    this.uses = freeFrom.map(() => new Uint8Array(teams.length));
  }

  /** Puts a hero, or nobody, in a slot and returns who was there. */
  put(at: number, slot: number, hero: number): number {
    const before = this.teams[at][slot];
    if (before !== EMPTY) {
      this.uses[before][at] = 0;
    }
    this.teams[at][slot] = hero;
    if (hero !== EMPTY) {
      this.uses[hero][at] = 1;
    }
    return before;
  }

  /** Whether a hero who is not in a battle could join it: rested, and with time to rest after. */
  canJoin(hero: number, at: number): boolean {
    if (at < this.freeFrom[hero]) {
      return false;
    }
    const uses = this.uses[hero];
    const last = Math.min(at + this.gap, uses.length);
    for (let other = Math.max(at - this.gap + 1, 0); other < last; other += 1) {
      if (uses[other] === 1) {
        return false;
      }
    }
    return true;
  }

  /** The hero's last battle before `at`, or -Infinity. */
  private lastBefore(hero: number, at: number): number {
    return at === 0
      ? Number.NEGATIVE_INFINITY
      : orElse(
          this.uses[hero].lastIndexOf(1, at - 1),
          Number.NEGATIVE_INFINITY
        );
  }

  /** The hero's first battle from `at` on, or Infinity. */
  private firstFrom(hero: number, at: number): number {
    return orElse(this.uses[hero].indexOf(1, at), Number.POSITIVE_INFINITY);
  }

  /** Whether two heroes could trade all their battles from `at` on. */
  canTrade(left: number, right: number, at: number): boolean {
    const follows = (hero: number, other: number): boolean => {
      const next = this.firstFrom(other, at);
      return (
        next >= this.freeFrom[hero] &&
        next - this.lastBefore(hero, at) >= this.gap
      );
    };
    return follows(left, right) && follows(right, left);
  }

  /** Battles from `at` on with exactly one of two heroes. */
  tradedBattles(left: number, right: number, at: number): number[] {
    const found: number[] = [];
    for (let battle = at; battle < this.teams.length; battle += 1) {
      if (this.uses[left][battle] !== this.uses[right][battle]) {
        found.push(battle);
      }
    }
    return found;
  }
}

/** Fills the battles in order with rested heroes: missing roles first, then the strongest. */
const fillInOrder = (
  schedule: Schedule,
  values: readonly (readonly number[])[],
  roles: readonly number[],
  scorer: Scorer
): void => {
  for (const [at, team] of schedule.teams.entries()) {
    const rested = [...values.keys()]
      .filter((hero) => schedule.canJoin(hero, at))
      .toSorted((left, right) => values[right][at] - values[left][at]);
    for (const slot of team.keys()) {
      const [wanted] = scorer.missingRoles(team);
      const free = rested.filter((hero) => !team.includes(hero));
      const hero = free.find((entry) => roles[entry] === wanted) ?? free[0];
      if (hero !== undefined) {
        schedule.put(at, slot, hero);
      }
    }
  }
};

/** One slot changing hands. */
interface Change {
  at: number;
  hero: number;
  slot: number;
}

/** Picks random changes that keep the rest rule; null when the pick doesn't. */
const createMoves = (
  schedule: Schedule,
  heroCount: number,
  random: () => number
): (() => Change[] | null) => {
  const { teams } = schedule;
  const below = (bound: number): number => Math.floor(random() * bound);

  /** Someone else takes a hero's place. */
  const replace = (): Change[] | null => {
    const at = below(teams.length);
    const hero = below(heroCount);
    return schedule.canJoin(hero, at)
      ? [{ at, hero, slot: below(teams[at].length) }]
      : null;
  };

  /** Two heroes of different battles change places. */
  const swap = (): Change[] | null => {
    const at = below(teams.length);
    const otherAt = below(teams.length);
    const slot = below(teams[at].length);
    const otherSlot = below(teams[otherAt].length);
    const hero = teams[at][slot];
    const other = teams[otherAt][otherSlot];
    if (at === otherAt || hero === other || hero === EMPTY || other === EMPTY) {
      return null;
    }
    schedule.put(at, slot, EMPTY);
    schedule.put(otherAt, otherSlot, EMPTY);
    const isAllowed =
      schedule.canJoin(hero, otherAt) && schedule.canJoin(other, at);
    schedule.put(at, slot, hero);
    schedule.put(otherAt, otherSlot, other);
    return isAllowed
      ? [
          { at, hero: other, slot },
          { at: otherAt, hero, slot: otherSlot },
        ]
      : null;
  };

  /** Two heroes trade all their battles from one on. */
  const trade = (): Change[] | null => {
    const from = below(teams.length);
    const left = below(heroCount);
    const right = below(heroCount);
    if (left === right || !schedule.canTrade(left, right, from)) {
      return null;
    }
    return schedule.tradedBattles(left, right, from).map((at) => {
      const slot = teams[at].indexOf(left);
      return slot === -1
        ? { at, hero: left, slot: teams[at].indexOf(right) }
        : { at, hero: right, slot };
    });
  };

  return () => {
    const kind = random();
    if (kind < REPLACE_SHARE) {
      return replace();
    }
    return kind < REPLACE_SHARE + SWAP_SHARE ? swap() : trade();
  };
};

/**
 * The search, as a generator that yields every few milliseconds of work so the caller can pause
 * or stop it. `heroes` are the ones to pick from (`pickableHeroes`).
 *
 * @yields {HuntSearchState} How far it is, and the best plan so far.
 */
export function* searchHunt({
  heroes,
  items,
  moves = SEARCH_MOVES,
  start = WHOLE_TIER,
  tier,
}: HuntSearchInput): Generator<HuntSearchState, HuntPlan> {
  const battles = huntBattles(tier).slice(start.from);
  const values = heroValues(battles, heroes, items);
  const roles = heroes.map((hero) => roleOf(hero.id));
  const scorer = createScorer(battles, values, roles);
  const schedule = new Schedule(
    battles.map(({ battle }) =>
      battle.lanes.flatMap((lane) => lane.slots).map(() => EMPTY)
    ),
    heroes.map((hero) => heroFreeFrom(hero, start) - start.from),
    restGap(tier)
  );
  const { teams } = schedule;
  fillInOrder(schedule, values, roles, scorer);

  const scores = teams.map(scorer.score);
  let score = sumOf(scores);
  let best = teams.map((team) => [...team]);
  let bestScore = score;

  const plan = (): HuntPlan => {
    const planned = battles.map((battle, at): PlannedBattle => {
      const team = best[at].filter((hero) => hero !== EMPTY);
      return {
        ...battle,
        emptySlots: best[at].length - team.length,
        heroes: team
          .toSorted((left, right) => values[right][at] - values[left][at])
          .map((hero) => ({
            hero: heroes[hero],
            tier: heroTier(heroes[hero], TREASURE_HUNT_MODE),
          })),
        missingRoles: scorer
          .missingRoles(team)
          .map((role) => ROLES[role].label),
        strength: scorer.strength(team, at),
      };
    });
    return {
      battles: planned,
      emptySlots: sumOf(planned.map((battle) => battle.emptySlots)),
      score: bestScore,
    };
  };

  if (battles.length === 0 || heroes.length === 0) {
    return plan();
  }

  const random = seededRandom();
  const pickMove = createMoves(schedule, heroes.length, random);
  for (let move = 0; move < moves; move += 1) {
    if (move % MOVES_PER_STEP === 0) {
      yield { plan, progress: move / moves };
    }
    const changes = pickMove();
    if (changes !== null && changes.length > 0) {
      const undo = changes.map(({ at, hero, slot }): Change => ({
        at,
        hero: schedule.put(at, slot, hero),
        slot,
      }));
      let gain = 0;
      for (const { at } of changes) {
        gain += scorer.score(teams[at], at) - scores[at];
      }
      const heat = HOT * (COLD / HOT) ** (move / moves);
      if (gain >= 0 || random() < Math.exp(gain / heat)) {
        for (const { at } of changes) {
          scores[at] = scorer.score(teams[at], at);
        }
        score += gain;
        if (score > bestScore + EPSILON) {
          bestScore = score;
          best = teams.map((team) => [...team]);
        }
      } else {
        for (const { at, hero, slot } of undo) {
          schedule.put(at, slot, hero);
        }
      }
    }
  }
  return plan();
}
