import { formatDuration } from "@hoh-tools/events-ui/duration";
import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";
import { LIMITED_RESOURCES } from "@hoh-tools/gamedata/resources";
import type { LimitedResource } from "@hoh-tools/gamedata/resources";

import { resourceAlertId } from "./alert-definitions";
import type { TemplateValues } from "./alert-template";
import { amountAt, fullAt, limitOf, reachedAt } from "./resource-state";
import type { ResourceState } from "./resource-state";
import { leadOf, resolveRule } from "./settings";
import type { AlertSettings, AlertWhen } from "./settings";

/** Which resources the player should hear about, and when to look again. */

/** What was last known about the alert of one resource. */
interface WatchedResource {
  /** What the player asked for: a change starts over, without an alert. */
  goal: string;
  isReached: boolean;
}

/** By resource id. What isn't in it has no alert, or none that counts now. */
export type WatchedResources = Readonly<Record<string, WatchedResource>>;

export interface DueResource {
  resource: LimitedResource;
  when: AlertWhen;
}

export interface ResourceCheck {
  due: DueResource[];
  /** When the next one is due, or null when nobody knows. */
  nextAt: number | null;
  watched: WatchedResources;
}

/** What ends sooner than this counts as full. */
const FULL_MS = 30_000;

/** The events that some resources are for, by the id of their definition. */
const SEASONS: Readonly<Record<string, RegExp>> = {
  elite_arena_energy: /^EliteArena\d*$/u,
  pvp_energy: /^PvP$/u,
  treasure_hunt_attempt: /^TreasureHunt$/u,
  woa_stamina: /^woa_event/u,
};

/** Whether a resource can be spent now. Without a list of events, it counts as if it can. */
export const isInSeason = (
  resourceId: string,
  events: readonly GameEvent[] | undefined,
  now: number
): boolean => {
  const season = SEASONS[resourceId];
  return (
    season === undefined ||
    events === undefined ||
    events.some(
      ({ definitionId, endsAt, startsAt, state }) =>
        season.test(definitionId) &&
        state !== "ended" &&
        state !== "dismissed" &&
        startsAt <= now &&
        endsAt > now
    )
  );
};

/** When the next event starts that a resource is for. */
const nextSeasonAt = (
  resourceId: string,
  events: readonly GameEvent[] | undefined,
  now: number
): number =>
  Math.min(
    ...(events ?? [])
      .filter(
        ({ definitionId, startsAt }) =>
          SEASONS[resourceId]?.test(definitionId) === true && startsAt > now
      )
      .map(({ startsAt }) => startsAt)
  );

/** When a resource should alert; null when nobody knows. */
const alertAt = (
  state: ResourceState,
  resource: LimitedResource,
  when: AlertWhen
): number | null => {
  if (when.kind === "amount") {
    const target = Math.min(when.amount, limitOf(state, resource));
    return reachedAt(state, resource, target);
  }
  const end = fullAt(state, resource);
  const tracked = state.resources[resource.id];
  if (end === null || tracked === undefined) {
    return null;
  }
  const early = end - leadOf({ when });
  // What is full that soon after the player spent some alerts at the end.
  return early <= tracked.changedAt ? end : early;
};

const goalOf = (when: AlertWhen): string =>
  when.kind === "amount" ? `amount:${when.amount}` : `before:${when.minutes}`;

/**
 * An alert is due once its goal is reached, and again only after it no longer was. What was
 * reached before the player asked for the alert isn't reported.
 */
export const checkResources = (
  state: ResourceState,
  settings: AlertSettings,
  previous: WatchedResources,
  events: readonly GameEvent[] | undefined,
  now: number
): ResourceCheck => {
  const due: DueResource[] = [];
  const watched: Record<string, WatchedResource> = {};
  let nextAt = Number.POSITIVE_INFINITY;
  for (const resource of LIMITED_RESOURCES) {
    const { id } = resource;
    const { isOn, when } = resolveRule(settings, resourceAlertId(id));
    if (!isOn || state.resources[id] === undefined) {
      continue;
    }
    if (!isInSeason(id, events, now)) {
      nextAt = Math.min(nextAt, nextSeasonAt(id, events, now));
      continue;
    }
    const at = alertAt(state, resource, when);
    const isReached = at !== null && at <= now;
    const goal = goalOf(when);
    const before = previous[id];
    watched[id] = { goal, isReached };
    if (isReached && before?.goal === goal && !before.isReached) {
      due.push({ resource, when });
    }
    if (at !== null && at > now) {
      nextAt = Math.min(nextAt, at);
    }
  }
  return {
    due,
    nextAt: nextAt === Number.POSITIVE_INFINITY ? null : nextAt,
    watched,
  };
};

const statusOf = (
  state: ResourceState,
  { resource, when }: DueResource,
  now: number
): string => {
  const end = fullAt(state, resource);
  if (end !== null && end - now <= FULL_MS) {
    return "full";
  }
  if (when.kind === "amount") {
    return `reached ${when.amount.toLocaleString("en")}`;
  }
  return end === null ? "full" : `full in ${formatDuration(end - now)}`;
};

/** What the text of a resource's alert can say. */
export const resourceValues = (
  state: ResourceState,
  due: DueResource,
  server: string,
  now: number
): TemplateValues => ({
  amount: amountAt(state, due.resource, now).toLocaleString("en"),
  limit: limitOf(state, due.resource).toLocaleString("en"),
  name: due.resource.name,
  status: statusOf(state, due, now),
  world: server,
});
