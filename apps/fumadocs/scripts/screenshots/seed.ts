/**
 * The game data the screenshots show, in the shape the extension keeps it in
 * `browser.storage.local`. It comes from the captures committed in this repository, without
 * anything that names a player or an alliance.
 */
import path from "node:path";

import { applyEquipmentEvents } from "../../../../packages/equipment/src/snapshot.ts";
import {
  FIXTURE,
  FIXTURE_HEROES,
} from "../../../../packages/equipment/tests/fixture.ts";
import { loadSampleEvents } from "../../../../packages/events-ui/src/sample-events.ts";
import cityCapture from "../../../../packages/gamedata/startup/CityDTO.json" with { type: "json" };
import battleCalls from "../../../../packages/gamedata/tests/fixtures/battle-calls.json" with { type: "json" };
import { StorageKey } from "../../../../packages/proxy/src/enums.ts";

const SERVER = "demo";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const WEEK = 7 * DAY;
const LOCKED_ITEMS = 12;
/** A tier with an Exhaustion high enough to make the planner's work visible. */
const HUNT_TIER = 9;
const RESTING_HEROES = 5;

interface CapturedCity {
  buildings: {
    definition_id: string;
    rotation?: string;
    x?: number;
    y?: number;
  }[];
  definition_id: string;
  grid: { construction?: unknown; expansion_definition_id?: string }[];
}

const afterPrefix = (id: string, prefix: string): string =>
  id.startsWith(prefix) ? id.slice(prefix.length) : id;

const cities = (now: number): Record<string, unknown> =>
  Object.fromEntries(
    (cityCapture as unknown as CapturedCity[]).map((city) => {
      const cityId = afterPrefix(city.definition_id, "city.City_");
      return [
        cityId,
        {
          buildings: city.buildings.map((building) => ({
            id: afterPrefix(building.definition_id, "building.Building_"),
            rot:
              building.rotation === "BuildingRotationType_ROTATION_90" ? 1 : 0,
            x: building.x ?? 0,
            y: building.y ?? 0,
          })),
          capturedAt: now,
          cityId,
          expansions: city.grid
            .filter(
              (area) =>
                (area.expansion_definition_id ?? "") !== "" &&
                area.construction === undefined
            )
            .map((area) =>
              afterPrefix(
                area.expansion_definition_id ?? "",
                "expansion.Expansion_"
              )
            ),
          server: SERVER,
        },
      ];
    })
  );

const equipment = (now: number): unknown =>
  applyEquipmentEvents(
    undefined,
    [
      { heroes: FIXTURE.heroes, items: FIXTURE.equipments, kind: "full" },
      {
        ids: FIXTURE.equipments
          .filter((item) => item.equipment_rarity_definition_id.endsWith(".5"))
          .slice(0, LOCKED_ITEMS)
          .map((item) => String(item.id)),
        kind: "locks",
      },
    ],
    now
  );

/** The captured events, moved by whole weeks so that the calendar is as full today as it was then. */
const events = async (now: number): Promise<unknown[]> => {
  const captured = await loadSampleEvents();
  const starts = captured
    .map((event) => event.startsAt)
    .toSorted((a, b) => a - b);
  const middle = starts[Math.floor(starts.length / 2)] ?? now;
  const shift = Math.round((now - middle) / WEEK) * WEEK;
  return captured.map((event) => ({
    ...event,
    endsAt: event.endsAt + shift,
    startsAt: event.startsAt + shift,
  }));
};

const hunt = (now: number): unknown => ({
  defeated: [],
  encounter: 2,
  endsAt: now + 3 * DAY,
  eventId: "1",
  exhausted: Object.fromEntries(
    FIXTURE_HEROES.toSorted((left, right) => right.level - left.level)
      .slice(0, RESTING_HEROES)
      .map((hero, index) => [hero.id, index + 1])
  ),
  readAt: now,
  stage: 1,
  startsAt: now - 2 * DAY,
  tier: HUNT_TIER,
});

/** What is there of each resource with a limit: some full, some on their way. */
const resources = (now: number): unknown => {
  const amounts: Record<string, [amount: number, extraLimit?: number]> = {
    campaign_energy: [64],
    coins: [647_458, 975_000],
    elite_arena_energy: [5],
    food: [634_471, 975_000],
    pvp_energy: [3],
    research_points: [6],
    time_keys: [2],
    treasure_hunt_attempt: [8],
  };
  return {
    benefits: [],
    resources: Object.fromEntries(
      Object.entries(amounts).map(([id, [amount, extraLimit = 0]]) => [
        id,
        {
          amount,
          changedAt: now,
          extraLimit,
          readAt: now,
          refillAt: now - MINUTE,
        },
      ])
    ),
    wonders: {},
  };
};

/** Game calls of recorded battles, as the page hands them to the extension. */
export const BATTLE_MESSAGES: readonly object[] = Object.values(
  battleCalls as Record<
    string,
    { pathname: string; request?: string; response?: string }[]
  >
)
  .flat()
  .filter(({ response }) => response !== undefined)
  .map(({ pathname, request, response }) => ({
    payload: {
      event: "game",
      pathname,
      response,
      server: SERVER,
      source: "hoh-tools",
      ...(request !== undefined && { request }),
    },
    type: "hoh-tools:capture",
  }));

export const gameData = async (): Promise<Record<string, unknown>> => {
  const now = Date.now();
  return {
    [StorageKey.CITY_SNAPSHOTS]: cities(now),
    [StorageKey.EQUIPMENT_SNAPSHOTS]: { [SERVER]: equipment(now) },
    [StorageKey.GAME_EVENTS]: {
      [SERVER]: { events: await events(now), readAt: now - 5 * MINUTE },
    },
    [StorageKey.HUNT_PROGRESS]: { [SERVER]: [hunt(now)] },
    [StorageKey.RESOURCE_STATES]: { [SERVER]: resources(now) },
  };
};

/** A file of made-up builds, to import into the Builds tool. */
export const SAMPLE_BUILDS = JSON.stringify({
  builds: [
    {
      cons: [{ text: "Falls quickly when cavalry gets through" }],
      goodAgainst: [
        {
          comment: "They can't heal through the burst",
          id: "Healer",
          kind: "class",
        },
      ],
      heroId: "WilliamTell",
      loadouts: [
        {
          name: "Bosses",
          note: "Crit chance first: crit damage does little without it.",
          sets: ["Warrior", "Hunter"],
          slots: {
            Garment: { subs: ["AttackBonus", "CritDamage"] },
            Hand: { subs: ["CritDamage", "AttackBonus", "BaseDamageBonus"] },
            Hat: {
              main: ["CritChance", "AttackBonus"],
              subs: ["CritDamage", "AttackBonus", "AttackSpeed"],
            },
            Neck: {
              main: ["CritDamage"],
              subs: ["CritChance", "AttackBonus"],
            },
            Ring: {
              main: ["AttackSpeed", "CritDamage"],
              subs: ["CritChance", "AttackBonus"],
            },
          },
        },
      ],
      name: "Boss killer",
      notes: "Keep a Defender in front of him and let him stand still.",
      pairedWith: [
        { comment: "Holds the front", id: "JuliusCaesar", kind: "hero" },
      ],
      pantheon: {
        layer1_node1_SingleStriker: 1,
        layer1_node2_SingleStriker: 1,
        layer2_node3_SingleStriker: 1,
        layer2_node4_SingleStriker: 1,
        layer3_node2_SingleStriker: 1,
        layer3_node3_SingleStriker: 1,
        layer4_node1_SingleStriker: 1,
        layer4_node3_SingleStriker: 1,
      },
      pros: [{ text: "High damage on one target" }, { text: "Long range" }],
      relics: [
        { id: "Mjolnir", step: 10 },
        { id: "Lyre", note: "Cheaper to level", step: 9 },
      ],
      weakAgainst: [
        { comment: "Reaches him first", id: "Cavalry", kind: "unitType" },
      ],
    },
    {
      heroId: "WilliamTell",
      name: "First steps",
      relics: [{ id: "Lyre", step: 6 }],
    },
    {
      heroId: "Hatshepsut",
      name: "Team healer",
      relics: [{ id: "RodOfAsclepius", step: 9 }],
    },
  ],
  kind: "hoh-tools.hero-builds",
  version: 1,
});

/** Where the images go, by guide section. */
export const IMAGES_DIR = path.join(
  import.meta.dirname,
  "../../src/assets/guides"
);
