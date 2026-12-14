/**
 * Finds the strongest teams for a battle from the heroes the player owns. No React here, so it
 * can be tested.
 *
 * A team's score is the sum of its heroes' strengths, each raised by how well the team's shared
 * items fit them. Alone with every item a hero can only do better than in a team, so those "solo"
 * scores bound any team from above. The search fills the slots strongest first and skips whatever
 * cannot beat the teams already found; when nothing is left the best team is proven.
 *
 * Full teams are geared with `planTeam`, like the plan shown once a team is placed, but with a
 * smaller solver budget: when heroes fight over few items a proven plan can take seconds, and a
 * capped one is within a percent or so. If any plan was capped the result is not called proven.
 */
import { heroBoosts, stageById } from "@hoh-tools/battles/data";
import type { Battle, HeroSlot } from "@hoh-tools/battles/data";
import { encounterProfile } from "@hoh-tools/battles/tuning";
import { heroById } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import {
  FALLBACK_MODE,
  gearedStrength,
  heroStrength,
  heroTier,
  strengthDef,
} from "@hoh-tools/equipment/strength";
import { allocateTeam } from "@hoh-tools/equipment/team";

import {
  DEFAULT_PRIORITY,
  allowedIn,
  placeHero,
  planTeam,
  tuneHero,
  validPicks,
} from "./team-model.ts";
import type {
  SlotPick,
  TeamSetup,
  TunedHero,
  TunedMember,
} from "./team-model.ts";

/** Teams returned, best first. */
export const TOP_TEAMS = 5;
/** Work before settling for the best teams found so far. */
export const SEARCH_BUDGET_MS = 2000;
/** Solver nodes per team and slot group while searching. */
export const SEARCH_NODE_BUDGET = 10_000;
/** Work in one go before the page gets a turn. */
const SLICE_MS = 12;
/** Search nodes between two chances to pause. */
const NODES_PER_STEP = 1024;
const EPSILON = 1e-9;

export interface Role {
  classes: readonly string[];
  label: string;
}

/** What a balanced team needs. No class is in two roles. */
export const ROLES: readonly Role[] = [
  { classes: ["Defender"], label: "Defender" },
  { classes: ["Healer", "Supporter"], label: "Healer or Supporter" },
];

export interface FoundHero {
  fit: number;
  hero: OwnedHero;
  slotId: number;
  /** The game's tier for the battle's mode. */
  tier: string;
}

export interface FoundTeam {
  /** In slot order. */
  heroes: FoundHero[];
  score: number;
  slots: Record<string, SlotPick>;
}

export interface SearchState {
  /** Teams geared and scored so far. */
  evaluated: number;
  /** Roles left out of a balanced team: no slot or hero can fill them. */
  missingRoles: string[];
  /** The best teams so far, best first. */
  teams: FoundTeam[];
}

export interface SearchResult extends SearchState {
  /** True when the teams are proven to be the best ones. */
  exact: boolean;
}

const EMPTY_STATE: SearchState = { evaluated: 0, missingRoles: [], teams: [] };

/** A hero in a lane, with the most they can add to a team. */
interface Option {
  bound: number;
  /** Index into `ROLES`, or -1. */
  role: number;
  strength: number;
  tuned: TunedHero;
}

interface FreeSlot {
  lane: number;
  options: Option[];
  /** Same lane and rules as the previous free slot, so their heroes are interchangeable. */
  sameAsPrevious: boolean;
  slot: HeroSlot;
}

interface Placed {
  member: TunedMember;
  strength: number;
}

/** Roles still to cover, as a bit mask over `ROLES`. */
type RoleMask = number;

const ALL_ROLES: RoleMask = 2 ** ROLES.length - 1;

const hasRole = (mask: RoleMask, role: number): boolean =>
  role >= 0 && Math.floor(mask / 2 ** role) % 2 === 1;

const withoutRole = (mask: RoleMask, role: number): RoleMask =>
  hasRole(mask, role) ? mask - 2 ** role : mask;

const roleCount = (mask: RoleMask): number =>
  ROLES.filter((_, role) => hasRole(mask, role)).length;

const roleOf = (heroId: string): number =>
  ROLES.findIndex((role) =>
    role.classes.includes(heroById(heroId)?.class ?? "")
  );

const setupTierMode = (setup: TeamSetup): string =>
  (setup.stageId === null ? undefined : stageById(setup.stageId)?.tierMode) ??
  FALLBACK_MODE;

const strengthIn = (
  battle: Battle,
  setup: TeamSetup,
  { hero, matchup }: Pick<TunedHero, "hero" | "matchup">
): number =>
  heroStrength(hero, {
    boosts: heroBoosts(battle, hero.id, strengthDef(hero)?.rarity ?? 0),
    matchup: setup.disabled.includes("color") ? null : matchup,
    tierMode: setupTierMode(setup),
  });

/**
 * Upper bounds for filling the free slots from an index on while covering the roles of a mask:
 * each slot takes its best hero, or its best hero of a missing role. -Infinity when the roles
 * cannot be covered. `bounds[index][mask]`.
 */
const roleBounds = (free: readonly FreeSlot[]): number[][] => {
  const masks = [...Array.from({ length: ALL_ROLES + 1 }).keys()];
  let next = masks.map((mask) => (mask === 0 ? 0 : Number.NEGATIVE_INFINITY));
  const bounds = [next];
  for (const { options } of free.toReversed()) {
    const after = next;
    next = masks.map((mask) => {
      let best =
        (options[0]?.bound ?? 0) + (after[mask] ?? Number.NEGATIVE_INFINITY);
      for (const role of ROLES.keys()) {
        const option = hasRole(mask, role)
          ? options.find((entry) => entry.role === role)
          : undefined;
        if (option !== undefined) {
          const rest =
            after[withoutRole(mask, role)] ?? Number.NEGATIVE_INFINITY;
          best = Math.max(best, option.bound + rest);
        }
      }
      return best;
    });
    bounds.unshift(next);
  }
  return bounds;
};

/**
 * Upper bound for filling the free slots from an index on with different heroes in each run of
 * interchangeable slots, starting at a position of the first one's list.
 */
const orderBound = (
  free: readonly FreeSlot[]
): ((index: number, position: number) => number) => {
  const sums = free.map(({ options }) => {
    const running = [0];
    for (const option of options) {
      running.push((running.at(-1) ?? 0) + option.bound);
    }
    return running;
  });
  return (start, position) => {
    let total = 0;
    let index = start;
    let from = position;
    while (index < free.length) {
      let end = index + 1;
      while (free[end]?.sameAsPrevious === true) {
        end += 1;
      }
      const running = sums[index] ?? [0];
      const first = free[index]?.sameAsPrevious === true ? from : 0;
      const last = running.length - 1;
      total +=
        (running[Math.min(first + end - index, last)] ?? 0) -
        (running[Math.min(first, last)] ?? 0);
      index = end;
      from = 0;
    }
    return total;
  };
};

/** The most roles of the mask that can be covered, earlier roles first. */
const coverableRoles = (mask: RoleMask, bounds: readonly number[]): RoleMask =>
  [...bounds.keys()]
    .filter(
      (subset) =>
        ROLES.every(
          (_, role) => !hasRole(subset, role) || hasRole(mask, role)
        ) &&
        (bounds[subset] ?? Number.NEGATIVE_INFINITY) > Number.NEGATIVE_INFINITY
    )
    .toSorted(
      (left, right) => roleCount(right) - roleCount(left) || left - right
    )[0] ?? 0;

const sameRules = (left: HeroSlot, right: HeroSlot): boolean =>
  left.classes.length === right.classes.length &&
  left.classes.every((classId) => right.classes.includes(classId));

/** Only teams that fill as many slots as the best filled one. */
const fullest = (teams: readonly FoundTeam[]): FoundTeam[] => {
  const most = Math.max(0, ...teams.map((team) => team.heroes.length));
  return teams.filter(
    (team) => team.heroes.length === most && team.heroes.length > 0
  );
};

/**
 * The search, as a generator that yields its state every few milliseconds of work so the caller
 * can pause or stop it, and returns the result when nothing better is left.
 *
 * `heroes` are the heroes to pick from: owned ones with equipment weights (`pickableHeroes`).
 *
 * @yields {SearchState} The best teams so far.
 */
// The set-up and the recursive visit share the same tables.
// oxlint-disable-next-line max-lines-per-function
export function* searchTeams(
  battle: Battle,
  setup: TeamSetup,
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): Generator<SearchState, SearchResult> {
  const disabled = new Set(setup.disabled);
  const heroIndex = new Map(heroes.map((hero) => [hero.id, hero]));
  const picks = setup.keepPlaced
    ? validPicks(battle, setup, new Set(heroIndex.keys()))
    : new Map<number, SlotPick>();
  const kept = new Set([...picks.values()].map((pick) => pick.heroId));
  const slots = battle.lanes.flatMap((lane) =>
    lane.slots.map((slot) => ({ lane: lane.index, slot }))
  );
  const candidates = heroes.filter(
    (hero) =>
      !kept.has(hero.id) &&
      slots.some(({ slot }) => allowedIn(hero.id, battle, slot))
  );

  // Items worn by heroes who cannot join are out of reach unless the team may take them.
  const reachable = new Set([...kept, ...candidates.map((hero) => hero.id)]);
  const pool = setup.allowTaking
    ? items
    : items.filter(
        (item) => item.heroId === null || reachable.has(item.heroId)
      );
  const optionFor = (hero: OwnedHero, lane: number): Option => {
    const tuned = tuneHero(
      hero,
      encounterProfile(battle, lane),
      disabled,
      setup.statPriorities[hero.id]
    );
    const strength = strengthIn(battle, setup, tuned);
    const solo = allocateTeam(
      [{ hero, priority: DEFAULT_PRIORITY, weights: tuned.weights }],
      pool,
      { mode: setup.mode }
    );
    const fit = solo.members[0]?.build.fit ?? 0;
    return {
      bound: gearedStrength(strength, fit),
      role: roleOf(hero.id),
      strength,
      tuned,
    };
  };

  let state = EMPTY_STATE;

  // Heroes that stay, and what they add at most.
  const fixed: Placed[] = [];
  let fixedBound = 0;
  let wanted: RoleMask = setup.balanced ? ALL_ROLES : 0;
  for (const { lane, slot } of slots) {
    const pick = picks.get(slot.id);
    const hero = pick === undefined ? undefined : heroIndex.get(pick.heroId);
    if (pick !== undefined && hero !== undefined) {
      const option = optionFor(hero, lane);
      fixed.push({
        member: placeHero(option.tuned, slot.id, pick.priority),
        strength: option.strength,
      });
      fixedBound += option.bound;
      wanted = withoutRole(wanted, option.role);
      yield state;
    }
  }

  // Every candidate in every lane with a free slot, strongest first.
  const free: FreeSlot[] = [];
  const byLane = new Map<number, Option[]>();
  for (const { lane, slot } of slots) {
    if (!picks.has(slot.id)) {
      let laneOptions = byLane.get(lane);
      if (laneOptions === undefined) {
        laneOptions = [];
        for (const hero of candidates) {
          laneOptions.push(optionFor(hero, lane));
          yield state;
        }
        laneOptions.sort((left, right) => right.bound - left.bound);
        byLane.set(lane, laneOptions);
      }
      const previous = free.at(-1);
      free.push({
        lane,
        options: laneOptions.filter((option) =>
          allowedIn(option.tuned.hero.id, battle, slot)
        ),
        sameAsPrevious:
          previous !== undefined &&
          previous.lane === lane &&
          sameRules(previous.slot, slot),
        slot,
      });
    }
  }

  const bounds = roleBounds(free);
  const required = coverableRoles(wanted, bounds[0] ?? []);
  state = {
    ...state,
    missingRoles: ROLES.filter(
      (_, role) => hasRole(wanted, role) && !hasRole(required, role)
    ).map((role) => role.label),
  };
  const boundFrom = orderBound(free);
  const slotOrder = new Map(slots.map(({ slot }, index) => [slot.id, index]));
  const chosen: Placed[] = [];
  const used = new Set<string>();
  let nodes = 0;
  let plansProven = true;

  const toBeat = (): number =>
    state.teams.length < TOP_TEAMS
      ? Number.NEGATIVE_INFINITY
      : (state.teams.at(-1)?.score ?? 0) + EPSILON;

  const evaluate = (): void => {
    // In slot order, like the members of the plan the team is shown with once placed.
    const team = [...fixed, ...chosen].toSorted(
      (left, right) =>
        (slotOrder.get(left.member.slotId) ?? 0) -
        (slotOrder.get(right.member.slotId) ?? 0)
    );
    const plan = planTeam(
      team.map((entry) => entry.member),
      items,
      setup,
      SEARCH_NODE_BUDGET
    );
    plansProven &&= plan.exact;
    let score = 0;
    const found = team.map(({ member, strength }, index): FoundHero => {
      const fit = plan.members[index]?.build.fit ?? 0;
      score += gearedStrength(strength, fit);
      return {
        fit,
        hero: member.hero,
        slotId: member.slotId,
        tier: heroTier(member.hero, setupTierMode(setup)),
      };
    });
    const teamSlots = Object.fromEntries(
      team.map(({ member }) => [
        String(member.slotId),
        { heroId: member.hero.id, priority: member.member.priority },
      ])
    );
    state = {
      ...state,
      evaluated: state.evaluated + 1,
      teams: [...state.teams, { heroes: found, score, slots: teamSlots }]
        .toSorted((left, right) => right.score - left.score)
        .slice(0, TOP_TEAMS),
    };
  };

  function* visit(
    index: number,
    from: number,
    sum: number,
    missing: RoleMask
  ): Generator<SearchState, void> {
    nodes += 1;
    if (nodes % NODES_PER_STEP === 0) {
      yield state;
    }
    const entry = free[index];
    if (entry === undefined) {
      evaluate();
      yield state;
      return;
    }
    const { options, sameAsPrevious, slot } = entry;
    // One past the last option leaves the slot empty: the player may own too few heroes for it.
    for (
      let position = sameAsPrevious ? from : 0;
      position <= options.length;
      position += 1
    ) {
      const option = options[position];
      const total = sum + (option?.bound ?? 0);
      const after = Math.min(position + 1, options.length);
      const rest = boundFrom(index + 1, after);
      if (total + rest <= toBeat()) {
        // Later options are weaker still.
        break;
      }
      const heroId = option?.tuned.hero.id;
      const left = withoutRole(missing, option?.role ?? -1);
      const roleRest = bounds[index + 1]?.[left] ?? Number.NEGATIVE_INFINITY;
      const isPromising = total + Math.min(rest, roleRest) > toBeat();
      if (isPromising && (heroId === undefined || !used.has(heroId))) {
        if (option !== undefined && heroId !== undefined) {
          used.add(heroId);
          chosen.push({
            member: placeHero(option.tuned, slot.id, DEFAULT_PRIORITY),
            strength: option.strength,
          });
        }
        yield* visit(index + 1, after, total, left);
        if (heroId !== undefined) {
          used.delete(heroId);
          chosen.pop();
        }
      }
    }
  }
  yield* visit(0, 0, fixedBound, required);

  return {
    ...state,
    exact: plansProven,
    teams: fullest(state.teams),
  };
}

/** Resolves on the next turn of the event loop, so the page can paint and react. */
const nextTurn = (): Promise<void> =>
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in browsers
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

export interface RunOptions {
  /** Milliseconds of work before settling for the best teams so far. */
  budgetMs?: number;
  now?: () => number;
  /** Stops the search early; it still resolves with the best teams so far. */
  signal?: AbortSignal;
}

/** Runs a search in short slices on this thread until it is done, stopped or out of budget. */
export const runTeamSearch = async (
  search: Generator<SearchState, SearchResult>,
  {
    budgetMs = SEARCH_BUDGET_MS,
    now = () => performance.now(),
    signal,
  }: RunOptions = {}
): Promise<SearchResult> => {
  let state = EMPTY_STATE;
  let worked = 0;
  const isStopped = (): boolean => signal?.aborted === true;
  while (worked < budgetMs && !isStopped()) {
    const started = now();
    let spent = 0;
    while (spent < SLICE_MS) {
      const step = search.next();
      if (step.done === true) {
        return step.value;
      }
      state = step.value;
      spent = now() - started;
    }
    worked += spent;
    // oxlint-disable-next-line no-await-in-loop -- the turns between slices are the point
    await nextTurn();
  }
  return {
    ...state,
    exact: false,
    teams: fullest(state.teams),
  };
};
