import { expect, test } from "bun:test";

import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

import { checkResources, isInSeason, resourceValues } from "./resource-checks";
import type { WatchedResources } from "./resource-checks";
import { applyResourceEvents, EMPTY_RESOURCE_STATE } from "./resource-state";
import type { ResourceState } from "./resource-state";
import { DEFAULT_ALERT_SETTINGS } from "./settings";
import type { AlertRule } from "./settings";

const NOW = Date.parse("2027-01-02T12:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const read = (
  id: string,
  amount: number,
  now: number,
  state: ResourceState = EMPTY_RESOURCE_STATE,
  refillAt?: number
): ResourceState =>
  applyResourceEvents(
    state,
    {
      benefits: null,
      readings: [{ amount, id, ...(refillAt !== undefined && { refillAt }) }],
      wonders: {},
    },
    now
  );
const check = (
  state: ResourceState,
  id: string,
  rule: AlertRule,
  now: number,
  watched: WatchedResources = {},
  events?: GameEvent[]
) =>
  checkResources(
    state,
    {
      ...DEFAULT_ALERT_SETTINGS,
      rules: { [`resource:${id}`]: { isOn: true, ...rule } },
    },
    watched,
    events,
    now
  );
const event = (definitionId: string, startsAt: number): GameEvent => ({
  components: [],
  definitionId,
  endsAt: startsAt + 24 * HOUR,
  id: "1",
  startsAt,
  state: "active",
});

/** 4 of 5 tokens, the last one in an hour. */
const FOUR = read("pvp_energy", 4, NOW, EMPTY_RESOURCE_STATE, NOW - HOUR);

test("alerts once when full, and again after the player spends", () => {
  const first = check(FOUR, "pvp_energy", {}, NOW);
  expect(first).toMatchObject({ due: [], nextAt: NOW + HOUR });

  const full = check(FOUR, "pvp_energy", {}, NOW + HOUR, first.watched);
  expect(full.due.map(({ resource }) => resource.id)).toEqual(["pvp_energy"]);
  expect(full.nextAt).toBeNull();
  const again = check(FOUR, "pvp_energy", {}, NOW + 2 * HOUR, full.watched);
  expect(again.due).toEqual([]);

  const spentAt = NOW + 2 * HOUR;
  const spent = read("pvp_energy", 4, spentAt, FOUR);
  const armed = check(spent, "pvp_energy", {}, spentAt, again.watched);
  expect(armed).toMatchObject({ due: [], nextAt: NOW + 3 * HOUR });
  expect(
    check(spent, "pvp_energy", {}, NOW + 3 * HOUR, armed.watched).due
  ).toHaveLength(1);
});

test("doesn't report what was full before the alert was turned on or changed", () => {
  const full = read("pvp_energy", 5, NOW);
  const first = check(full, "pvp_energy", {}, NOW);
  expect(first.due).toEqual([]);
  const changed = check(
    full,
    "pvp_energy",
    { when: { amount: 3, kind: "amount" } },
    NOW,
    first.watched
  );
  expect(changed.due).toEqual([]);
});

test("alerts early, but not right after the player spent some", () => {
  const rule: AlertRule = { when: { kind: "before", minutes: 30 } };
  const early = check(FOUR, "pvp_energy", rule, NOW);
  expect(early.nextAt).toBe(NOW + 30 * MINUTE);
  const due = check(FOUR, "pvp_energy", rule, NOW + 30 * MINUTE, early.watched);
  expect(due.due).toHaveLength(1);

  // Spent when only 20 minutes were left: the next alert comes at the end.
  const late = NOW + 40 * MINUTE;
  const spent = read("pvp_energy", 4, late, read("pvp_energy", 5, late, FOUR));
  const next = check(spent, "pvp_energy", rule, late, due.watched);
  expect(next).toMatchObject({ due: [], nextAt: NOW + HOUR });
});

test("alerts at an amount, at most at the limit", () => {
  const stamina = read("campaign_energy", 50, NOW, EMPTY_RESOURCE_STATE, NOW);
  const at = (amount: number): number | null =>
    check(stamina, "campaign_energy", { when: { amount, kind: "amount" } }, NOW)
      .nextAt;
  expect(at(80)).toBe(NOW + 30 * 3 * MINUTE);
  expect(at(500)).toBe(NOW + 50 * 3 * MINUTE);
});

test("what nobody can foresee alerts when the game reports it", () => {
  const few = read("negotiation_wildcard", 10, NOW);
  const { nextAt, watched } = check(few, "negotiation_wildcard", {}, NOW);
  expect(nextAt).toBeNull();
  const many = read("negotiation_wildcard", 1200, NOW + 1, few);
  expect(
    check(many, "negotiation_wildcard", {}, NOW + 1, watched).due
  ).toHaveLength(1);
});

test("counts only while the event runs that it is for", () => {
  expect(isInSeason("campaign_energy", [], NOW)).toBe(true);
  expect(isInSeason("pvp_energy", undefined, NOW)).toBe(true);
  expect(isInSeason("pvp_energy", [event("PvP", NOW - HOUR)], NOW)).toBe(true);
  expect(
    isInSeason("treasure_hunt_attempt", [event("TreasureHuntShop", NOW)], NOW)
  ).toBe(false);

  const before = check(FOUR, "pvp_energy", {}, NOW, {}, [
    event("PvP", NOW + 2 * HOUR),
  ]);
  expect(before).toEqual({ due: [], nextAt: NOW + 2 * HOUR, watched: {} });
});

test("tells how full it is", () => {
  const [due] = check(FOUR, "pvp_energy", {}, NOW + HOUR, {
    pvp_energy: { goal: "before:0", isReached: false },
  }).due;
  if (due === undefined) {
    throw new Error("The alert is not due");
  }
  expect(resourceValues(FOUR, due, "un1", NOW + HOUR)).toEqual({
    amount: "5",
    limit: "5",
    name: "Arena Tokens",
    status: "full",
    world: "un1",
  });
  expect(resourceValues(FOUR, due, "un1", NOW + 30 * MINUTE).status).toBe(
    "full in 30 min"
  );
});
