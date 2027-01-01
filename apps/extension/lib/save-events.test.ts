import { expect, test } from "bun:test";

import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

// The module names its storage key with WXT's global, which tests don't have; it isn't used here.
import { mergeEvents } from "./save-events";

const event = (
  id: string,
  progress: number | null,
  isActive: boolean
): GameEvent => ({
  components: [],
  definitionId: "X",
  endsAt: 2,
  id,
  milestones: [{ id: "lane", kind: "points", progress, steps: [] }],
  promotions: [
    {
      featured: [],
      guaranteedAfter: 0,
      id: "promotion",
      isActive,
      multiplier: isActive ? 10 : 1,
      portals: [],
      starMultipliers: [],
    },
  ],
  startsAt: 1,
  state: "active",
});
const UNKNOWN = { age: null, tier: null };
const stored = {
  events: [event("1", 364, true), event("2", null, false)],
  profile: { age: "age.ByzantineEra", tier: 4 },
  readAt: 1,
};

test("a partial list keeps the other events and what it doesn't tell", () => {
  const merged = mergeEvents(
    stored,
    { events: [event("1", null, false)], profile: UNKNOWN },
    false,
    5
  );
  expect(merged).toEqual({ ...stored, readAt: 5 });
});

test("a full list replaces the events", () => {
  const listing = { events: [event("3", 0, false)], profile: UNKNOWN };
  const merged = mergeEvents(stored, listing, true, 5);
  expect(merged.events).toEqual(listing.events);
  expect(merged.profile).toEqual(stored.profile);
});
