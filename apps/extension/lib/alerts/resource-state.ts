import type {
  ResourceEvents,
  ResourceReading,
} from "@hoh-tools/gamedata/proto/resource-events";
import { limitedResourceById } from "@hoh-tools/gamedata/resources";
import type { LimitedResource } from "@hoh-tools/gamedata/resources";

/** How much the player has of each resource with a limit, now and later, on one server. */

export interface TrackedResource {
  amount: number;
  /** When the player last spent or got some, other than by waiting. */
  changedAt: number;
  /** What rewards added to the limit. */
  extraLimit: number;
  /** The game said that no more comes, whatever the limit we know. */
  isFull?: boolean;
  /** The timer is a guess: the game hasn't sent one since the extension was installed. */
  isGuess?: boolean;
  readAt: number;
  /** A moment one refill came or comes; all others are whole periods away. */
  refillAt?: number;
}

export interface ResourceState {
  /** Active subscription benefits. */
  benefits: readonly string[];
  /** By resource id. */
  resources: Readonly<Record<string, TrackedResource>>;
  /** Levels of active wonders. */
  wonders: Readonly<Record<string, number>>;
}

export const EMPTY_RESOURCE_STATE: ResourceState = {
  benefits: [],
  resources: {},
  wonders: {},
};

/** The entry of a list by level, whose first is level 1; the last one counts for what is above. */
const atLevel = (values: readonly number[], level: number): number | null =>
  level <= 0 ? null : (values[Math.min(level, values.length) - 1] ?? null);

/** The player's own limit: with rewards, wonders and subscriptions. */
export const limitOf = (
  { benefits, resources, wonders }: ResourceState,
  { id, limit, subscription, wonderBoost }: LimitedResource
): number => {
  const tracked = resources[id];
  const level = wonders[wonderBoost?.wonder ?? ""] ?? 0;
  const own =
    limit +
    (tracked?.extraLimit ?? 0) +
    (atLevel(wonderBoost?.limit ?? [], level) ?? 0);
  const factor =
    subscription !== undefined && benefits.includes(subscription.benefit)
      ? subscription.factor
      : 1;
  return tracked?.isFull === true
    ? Math.min(own * factor, tracked.amount)
    : own * factor;
};

/** Milliseconds between two refills; null for what doesn't refill. */
const periodOf = (
  { wonders }: ResourceState,
  { refill, wonderBoost }: LimitedResource
): number | null => {
  if (refill === undefined) {
    return null;
  }
  const level = wonders[wonderBoost?.wonder ?? ""] ?? 0;
  return refill.everyMs * (atLevel(wonderBoost?.pace ?? [], level) ?? 1);
};

/** The refills that came up to a moment, counted from `refillAt`. */
const refillsAt = (refillAt: number, period: number, moment: number): number =>
  Math.floor((moment - refillAt) / period);

/** How much there is now: what was read, and what has come since. */
export const amountAt = (
  state: ResourceState,
  resource: LimitedResource,
  now: number
): number => {
  const tracked = state.resources[resource.id];
  if (tracked === undefined) {
    return 0;
  }
  const { amount, readAt, refillAt } = tracked;
  const period = periodOf(state, resource);
  const limit = limitOf(state, resource);
  if (period === null || refillAt === undefined || amount >= limit) {
    return amount;
  }
  const refills =
    refillsAt(refillAt, period, now) - refillsAt(refillAt, period, readAt);
  return Math.min(
    limit,
    amount + Math.max(0, refills) * (resource.refill?.amount ?? 0)
  );
};

/**
 * When there will be that much. Null when nobody knows, or never; the moment it was read when it
 * was there already.
 */
export const reachedAt = (
  state: ResourceState,
  resource: LimitedResource,
  target: number
): number | null => {
  const tracked = state.resources[resource.id];
  if (tracked === undefined) {
    return null;
  }
  const { amount, readAt, refillAt } = tracked;
  if (amount >= target) {
    return readAt;
  }
  const period = periodOf(state, resource);
  const perRefill = resource.refill?.amount ?? 0;
  if (
    period === null ||
    refillAt === undefined ||
    perRefill <= 0 ||
    target > limitOf(state, resource)
  ) {
    return null;
  }
  const missing = Math.ceil((target - amount) / perRefill);
  return refillAt + (refillsAt(refillAt, period, readAt) + missing) * period;
};

/** When the limit is reached; see `reachedAt`. */
export const fullAt = (
  state: ResourceState,
  resource: LimitedResource
): number | null => reachedAt(state, resource, limitOf(state, resource));

const track = (
  state: ResourceState,
  resource: LimitedResource,
  { amount, extraLimit, isFull, refillAt }: ResourceReading,
  now: number
): TrackedResource => {
  const previous = state.resources[resource.id];
  const isAsExpected =
    previous !== undefined && amountAt(state, resource, now) === amount;
  const known: TrackedResource = {
    amount,
    changedAt: isAsExpected ? previous.changedAt : now,
    extraLimit: extraLimit ?? previous?.extraLimit ?? 0,
    readAt: now,
    ...(isFull === true && { isFull }),
  };
  if (resource.refill === undefined) {
    return known;
  }
  if (refillAt !== undefined) {
    return { ...known, refillAt };
  }
  // The timer keeps its rhythm while the amount changes, and while it is full.
  return previous?.refillAt === undefined
    ? { ...known, isGuess: true, refillAt: now }
    : {
        ...known,
        refillAt: previous.refillAt,
        ...(previous.isGuess === true && { isGuess: true }),
      };
};

/** The state after a game call; the same object when it changed nothing, so nothing is saved. */
export const applyResourceEvents = (
  state: ResourceState,
  { benefits, readings, wonders }: ResourceEvents,
  now: number
): ResourceState => {
  const withBoosts: ResourceState = {
    ...state,
    benefits: benefits ?? state.benefits,
    wonders: { ...state.wonders, ...wonders },
  };
  const tracked = readings.flatMap((reading) => {
    const resource = limitedResourceById(reading.id);
    return resource === undefined
      ? []
      : [[reading.id, track(withBoosts, resource, reading, now)] as const];
  });
  const isSame =
    tracked.length === 0 &&
    benefits === null &&
    Object.keys(wonders).length === 0;
  return isSame
    ? state
    : {
        ...withBoosts,
        resources: { ...state.resources, ...Object.fromEntries(tracked) },
      };
};
