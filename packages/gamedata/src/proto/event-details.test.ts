import { describe, expect, test } from "bun:test";

import { encodeStartup } from "../../tests/sample-startup.ts";
import type { MilestoneTrack } from "./event-details.ts";
import { readEventListing } from "./game-events.ts";
import type { GameEvent } from "./game-events.ts";

/** The events of the captured startup, as the game sent them. */
const { events, profile } = readEventListing(
  await encodeStartup(["InGameEventPush", "InventoryDTO", "RiftPromotionPush"])
);

const runsOf = (definitionId: string): GameEvent[] =>
  events.filter((event) => event.definitionId === definitionId);
const trackOf = (definitionId: string, run = 0): MilestoneTrack => {
  const track = runsOf(definitionId)[run]?.milestones?.[0];
  if (track === undefined) {
    throw new Error(`${definitionId} has no milestones`);
  }
  return track;
};
const collectedOf = ({ steps }: MilestoneTrack): number =>
  steps.filter(({ isCollected }) => isCollected).length;

const STAMINA_RUSH = "LeaderboardEvent_VictorianSherlock_1_StaminaRush_1";
const RALLY = "MilestoneEvent_VictorianSherlock_1_RallyOfHeroes_1";

describe("milestones", () => {
  test("a reward lane in order of points, with what the player has", () => {
    const track = trackOf(STAMINA_RUSH);
    expect(track.progress).toBe(364);
    expect(track.steps.map(({ points }) => points)).toEqual([
      200, 500, 800, 1050, 1300, 1800,
    ]);
    expect(track.steps.map(({ isCollected }) => isCollected)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(track.steps[2]?.rewards).toEqual([
      { amount: 600, id: "event_diogenes_chits", kind: "resource" },
    ]);
  });

  test("a run that hasn't started doesn't show the points of the current one", () => {
    expect(runsOf(STAMINA_RUSH)[1]?.state).toBe("blocked");
    expect(trackOf(STAMINA_RUSH, 1).progress).toBeNull();
  });

  test("the checkpoints of a pass add up", () => {
    const season = trackOf("SeasonPass_32");
    expect(season.steps.slice(0, 5).map(({ points }) => points)).toEqual([
      5, 15, 45, 90, 145,
    ]);
    expect(season.progress).toBe(110);
    expect(collectedOf(season)).toBe(4);
    expect(season.round).toBeUndefined();

    const seasonal = trackOf("Event_VictorianSherlock_1");
    expect(seasonal).toMatchObject({ kind: "pass", progress: 29, round: 1 });
    expect(collectedOf(seasonal)).toBe(3);
    // The first round has rewards of its own.
    expect(seasonal.steps[0]?.rewards).toEqual([
      { id: "MycroftHolmes", kind: "hero" },
    ]);
  });

  test("the levels of a wonder and the points of an alliance", () => {
    expect(trackOf("EventCity_Arabia_Petra")).toMatchObject({
      kind: "level",
      progress: 3,
    });
    const hunts = runsOf("TreasureHunt").map(({ milestones }) =>
      milestones?.map(({ kind, progress }) => ({ kind, progress }))
    );
    expect(hunts[0]).toEqual([{ kind: "alliance", progress: null }]);
  });
});

describe("portals", () => {
  test("an active promotion tells its portal, chance and guarantee", () => {
    const [event] = runsOf("SingleHeroRateUp_AlexanderTheGreat");
    expect(event?.promotions).toEqual([
      {
        featured: [{ id: "AlexanderTheGreat", kind: "hero" }],
        guaranteedAfter: 1,
        id: "SingleHeroRateUp_AlexanderTheGreat_Promotion_1",
        isActive: true,
        multiplier: 10,
        portals: ["Common"],
        starMultipliers: [],
      },
    ]);
  });

  test("an upcoming one only tells its heroes and the event's portal", () => {
    const [event] = runsOf("EventCity_Vikings_Yggdrasil");
    expect(event?.portals).toEqual(["Vikings"]);
    expect(event?.promotions?.[0]).toMatchObject({
      featured: [{ id: "Lagertha" }, { id: "IvarTheBoneless" }],
      isActive: false,
      multiplier: 1,
    });
  });

  test("points for every pull", () => {
    const points = runsOf(RALLY)[0]?.pullPoints ?? [];
    const pointsAt = (portal: string) =>
      points.find(({ portals }) => portals.includes(portal))?.points;
    expect(pointsAt("Common")).toBe(10);
    expect(pointsAt("Legendary")).toBe(200);
  });
});

test("the age and the difficulty of the hunt that runs", () => {
  expect(profile).toEqual({ age: "age.ByzantineEra", tier: 4 });
});
