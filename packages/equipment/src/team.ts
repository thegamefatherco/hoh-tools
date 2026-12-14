/**
 * Gears a whole team at once: every hero gets a build, no item goes to two heroes, and the
 * team's total `priority × fit` is as high as it can be.
 *
 * Slot groups never share items and a build's score is the sum of its group scores, so each
 * group (Armament, Adornment) is solved on its own. Within a group each hero has a ranked list
 * of combos (`kBestGroupCombos`), and a branch-and-bound search picks one combo per hero (or
 * none) with no item twice.
 *
 * The lists are cut at `k`, so each cut list ends in a "wildcard": a stand-in worth the list's
 * k-th combo that uses no items. Any combo past the cut is worth no more than that, so the
 * search with wildcards is a relaxation whose optimum bounds the true one. When the optimum
 * picks no wildcard it is a real plan and therefore the true optimum; otherwise the lists of
 * the heroes that picked one grow, up to `MAX_K`.
 */
import { describeBuild, kBestGroupCombos } from "./builds.ts";
import type { Build } from "./builds.ts";
import { GROUPS } from "./data.ts";
import type { Weights } from "./data.ts";
import type { OwnedHero, OwnedItem } from "./model.ts";
import { bestBuildScore } from "./score.ts";
import type { StatMode } from "./stats.ts";

export interface TeamMember {
  hero: OwnedHero;
  /** How much the hero's fit counts against the others' (1 = normal). */
  priority: number;
  /** The weights to score with: the hero's own or encounter-tuned ones. */
  weights: Weights;
}

export interface TeamOptions {
  /** Let the team take items worn by heroes outside it (unequipping is free). */
  allowTaking?: boolean;
  /** First list length per hero and group. */
  initialK?: number;
  /** Longest list per hero and group before giving up on proving the optimum. */
  maxK?: number;
  mode?: StatMode;
  /** Search nodes per group solve before settling for the best plan found. */
  nodeBudget?: number;
}

export interface MemberPlan {
  /** The hero's items in slot order; fewer than 5 when the pool runs out. */
  build: Build;
  heroId: string;
  priority: number;
  /** `priority × fit`. */
  value: number;
}

export interface TeamPlan {
  /** True when the plan is proven to be the best one. */
  exact: boolean;
  members: MemberPlan[];
  /** Sum of the members' values. */
  total: number;
}

export const INITIAL_K = 16;
export const MAX_K = 512;
/** Search nodes per group solve by default: a proven plan for nearly every team. */
export const NODE_BUDGET = 2_000_000;
const EPSILON = 1e-9;
/** How much a list grows when its wildcard is picked. */
const GROWTH = 4;

interface Candidate {
  itemIds: readonly string[];
  items: readonly OwnedItem[];
  value: number;
  wildcard: boolean;
}

interface Solution {
  choice: (Candidate | null)[];
  complete: boolean;
  value: number;
}

/**
 * Best choice of one candidate (or none) per hero, with no item twice. Lists are sorted best
 * first. `seed` is a known plan to beat: the search only keeps strictly better ones.
 */
const solveGroup = (
  lists: readonly (readonly Candidate[])[],
  nodeBudget: number,
  seed?: Solution
): Solution => {
  const order = [...lists.keys()].toSorted(
    (left, right) =>
      (lists[right]?.[0]?.value ?? 0) - (lists[left]?.[0]?.value ?? 0)
  );
  const used = new Set<string>();
  const isFree = (candidate: Candidate): boolean =>
    candidate.itemIds.every((id) => !used.has(id));

  /** What the heroes from `depth` on could add at most: each one's best free candidate. */
  const restBound = (depth: number): number => {
    let total = 0;
    for (const hero of order.slice(depth)) {
      const free = lists[hero]?.find(
        (candidate) => candidate.value <= 0 || isFree(candidate)
      );
      total += Math.max(free?.value ?? 0, 0);
    }
    return total;
  };

  const current: (Candidate | null)[] = lists.map(() => null);
  let best: Solution = seed ?? {
    choice: [...current],
    complete: true,
    value: 0,
  };
  let nodes = 0;

  const visit = (depth: number, value: number): void => {
    nodes += 1;
    if (nodes > nodeBudget) {
      best.complete = false;
      return;
    }
    const hero = order[depth];
    if (hero === undefined) {
      if (value > best.value + EPSILON) {
        best = { choice: [...current], complete: true, value };
      }
      return;
    }
    const rest = restBound(depth + 1);
    for (const candidate of lists[hero] ?? []) {
      if (
        candidate.value <= 0 ||
        value + candidate.value + rest <= best.value + EPSILON
      ) {
        break;
      }
      if (isFree(candidate)) {
        for (const id of candidate.itemIds) {
          used.add(id);
        }
        current[hero] = candidate;
        visit(depth + 1, value + candidate.value);
        current[hero] = null;
        for (const id of candidate.itemIds) {
          used.delete(id);
        }
      }
    }
    if (value + rest > best.value + EPSILON) {
      visit(depth + 1, value);
    }
  };
  visit(0, 0);
  return best;
};

/** The plan without its wildcards: real, so a floor for the next, longer lists. */
const withoutWildcards = (solution: Solution): Solution => {
  let value = 0;
  const choice = solution.choice.map((candidate) => {
    if (candidate === null || candidate.wildcard) {
      return null;
    }
    value += candidate.value;
    return candidate;
  });
  return { choice, complete: true, value };
};

const candidatesFor = (
  member: TeamMember,
  pool: readonly OwnedItem[],
  group: string,
  k: number,
  mode: StatMode,
  withWildcard: boolean
): Candidate[] => {
  const best = bestBuildScore(member.weights);
  if (best <= 0) {
    return [];
  }
  const scale = member.priority / best;
  const combos = kBestGroupCombos(pool, member.weights, group, { k, mode });
  const candidates = combos.map((combo): Candidate => ({
    itemIds: combo.items.map((item) => item.id),
    items: combo.items,
    value: combo.score * scale,
    wildcard: false,
  }));
  const last = candidates.at(-1);
  if (withWildcard && last !== undefined && combos.length === k) {
    candidates.push({
      itemIds: [],
      items: [],
      value: last.value,
      wildcard: true,
    });
  }
  return candidates;
};

/** One group, with each hero's list grown until the plan is proven or `maxK` is reached. */
const planGroup = (
  members: readonly TeamMember[],
  pool: readonly OwnedItem[],
  group: string,
  {
    initialK,
    maxK,
    mode,
    nodeBudget,
  }: Required<Omit<TeamOptions, "allowTaking">>
): { choice: (Candidate | null)[]; exact: boolean } => {
  const ks = members.map(() => initialK);
  let floor: Solution | undefined;
  for (;;) {
    const lists = members.map((member, index) =>
      candidatesFor(member, pool, group, ks[index] ?? initialK, mode, true)
    );
    const solution = solveGroup(lists, nodeBudget, floor);
    const grow = solution.choice.flatMap((candidate, index) =>
      candidate?.wildcard === true ? [index] : []
    );
    if (grow.length === 0) {
      return { choice: solution.choice, exact: solution.complete };
    }
    if (grow.some((index) => (ks[index] ?? 0) >= maxK)) {
      const capped = solveGroup(
        members.map((member, index) =>
          candidatesFor(member, pool, group, ks[index] ?? maxK, mode, false)
        ),
        nodeBudget,
        withoutWildcards(solution)
      );
      return { choice: capped.choice, exact: false };
    }
    floor = withoutWildcards(solution);
    for (const index of grow) {
      ks[index] = Math.min((ks[index] ?? initialK) * GROWTH, maxK);
    }
  }
};

/** The items the team may use: all of them, or only free ones and the team's own. */
export const teamPool = (
  members: readonly TeamMember[],
  items: readonly OwnedItem[],
  allowTaking: boolean
): OwnedItem[] => {
  if (allowTaking) {
    return [...items];
  }
  const team = new Set(members.map((member) => member.hero.id));
  return items.filter((item) => item.heroId === null || team.has(item.heroId));
};

/** The best builds for the whole team, with no item used twice. */
export const allocateTeam = (
  members: readonly TeamMember[],
  items: readonly OwnedItem[],
  {
    allowTaking = true,
    initialK = INITIAL_K,
    maxK = MAX_K,
    mode = "current",
    nodeBudget = NODE_BUDGET,
  }: TeamOptions = {}
): TeamPlan => {
  const pool = teamPool(members, items, allowTaking);
  const chosen: OwnedItem[][] = members.map(() => []);
  let exact = true;
  for (const group of GROUPS.keys()) {
    const plan = planGroup(members, pool, group, {
      initialK,
      maxK,
      mode,
      nodeBudget,
    });
    exact &&= plan.exact;
    for (const [index, candidate] of plan.choice.entries()) {
      chosen[index]?.push(...(candidate?.items ?? []));
    }
  }

  const plans = members.map((member, index): MemberPlan => {
    const build = describeBuild(
      member.hero,
      chosen[index] ?? [],
      items,
      mode,
      member.weights
    );
    return {
      build,
      heroId: member.hero.id,
      priority: member.priority,
      value: member.priority * build.fit,
    };
  });
  let total = 0;
  for (const plan of plans) {
    total += plan.value;
  }
  return { exact, members: plans, total };
};
