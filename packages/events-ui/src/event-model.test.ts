import { describe, expect, test } from "bun:test";

import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

import {
  bySearchOrder,
  matchesQuery,
  statusAt,
  toCalendarEvent,
} from "./event-model.ts";
import { loadSampleEvents } from "./sample-events.ts";

const NOW = Date.UTC(2026, 11, 20, 8);

const rawEvents = await loadSampleEvents();
const sample = rawEvents.map(toCalendarEvent);

/** Titles of the events a search finds, each once. */
const find = (query: string): string[] => [
  ...new Set(
    sample
      .filter((event) => matchesQuery(event, query))
      .map((event) => event.title)
  ),
];

const unknownEvent: GameEvent = {
  components: ["SomethingNewDTO"],
  definitionId: "BrandNew_WinterFair_2",
  endsAt: 2,
  id: "1",
  startsAt: 1,
  state: "prepared",
};

describe("toCalendarEvent", () => {
  test("names and places every event of a real startup", () => {
    const seen = new Map(
      sample.map((event) => [event.definitionId, [event.lane, event.title]])
    );
    expect(Object.fromEntries(seen)).toEqual({
      ArenaShop: ["extra", "Arena Shop"],
      AtlantisShop: ["extra", "Atlantis Shop"],
      ChronoShop: ["extra", "Chrono Shop"],
      EliteArena1: ["arena", "Elite Arena"],
      EliteArena4: ["arena", "Elite Arena"],
      EventCity_Arabia_Petra: ["culture", "Arabia - Petra"],
      EventCity_Vikings_Yggdrasil: ["culture", "Vikings - Yggdrasil"],
      Event_VictorianSherlock_1: ["seasonal", "Mycroft's Secret Line"],
      LeaderboardEvent_VictorianSherlock_1_GladiatorsGlory_1: [
        "challenge",
        "Gladiator's Glory",
      ],
      LeaderboardEvent_VictorianSherlock_1_HistoricSpoils_1: [
        "challenge",
        "Historic Spoils",
      ],
      LeaderboardEvent_VictorianSherlock_1_StaminaRush_1: [
        "challenge",
        "Stamina Rush",
      ],
      LoginEvent_Starter_AnneBonny: ["extra", "Welcome Bonus"],
      MilestoneEvent_VictorianSherlock_1_AnvilStrike_1: [
        "challenge",
        "Anvil Strike",
      ],
      MilestoneEvent_VictorianSherlock_1_PurpleTeslaTakedown_1: [
        "challenge",
        "Umbral Tesla Takedown",
      ],
      MilestoneEvent_VictorianSherlock_1_RallyOfHeroes_1: [
        "challenge",
        "Rally of Heroes",
      ],
      MilestoneEvent_VictorianSherlock_1_YellowTeslaTakedown_1: [
        "challenge",
        "Radiant Tesla Takedown",
      ],
      PiggyBank_researchPoints: ["extra", "Gem Vault"],
      PvP: ["arena", "Arena"],
      SeasonPass_32: ["pass", "Clues of the Crown"],
      SingleHeroRateUp_AlexanderTheGreat: ["promotion", "Alexander the Great"],
      TreasureHunt: ["hunt", "Treasure Hunt"],
      TreasureHuntShop: ["extra", "Treasure Hunt Shop"],
      daily_shop_offers: ["extra", "Daily Offer"],
      woa_event: ["atlantis", "Battle for Atlantis"],
    });
  });

  test("keeps an event of an unknown kind, under a readable name", () => {
    expect(toCalendarEvent(unknownEvent)).toMatchObject({
      lane: "other",
      title: "Brand New Winter Fair 2",
    });
  });

  test("splits Battle for Atlantis into its phases", () => {
    const atlantis = sample.find((event) => event.lane === "atlantis");
    expect(
      atlantis?.phases.map(({ endsAt, name, startsAt }) => [
        name,
        new Date(startsAt).toISOString(),
        new Date(endsAt).toISOString(),
      ])
    ).toEqual([
      [
        "Preparation Phase",
        "2026-12-14T12:00:00.000Z",
        "2026-12-16T12:00:00.000Z",
      ],
      [
        "Conflict Phase",
        "2026-12-16T12:00:00.000Z",
        "2026-12-23T12:00:00.000Z",
      ],
      [
        "Resolution Phase",
        "2026-12-23T12:00:00.000Z",
        "2026-12-28T12:00:00.000Z",
      ],
    ]);
  });

  test("tells Elite Arena weeks apart by their rule", () => {
    const rules = sample
      .filter((event) => event.title === "Elite Arena")
      .map((event) => event.rule?.name);
    expect(rules).toEqual(["Heal Curse", "Damage Over Time Boost"]);
  });
});

describe("statusAt", () => {
  test("goes by the dates, with the end excluded", () => {
    const span = { endsAt: 20, startsAt: 10 };
    expect([9, 10, 19, 20].map((now) => statusAt(span, now))).toEqual([
      "upcoming",
      "running",
      "running",
      "ended",
    ]);
  });
});

describe("search", () => {
  test("lists running events, then upcoming, then ended ones", () => {
    const statuses = sample
      .toSorted(bySearchOrder(NOW))
      .map((event) => statusAt(event, NOW));
    expect([...new Set(statuses)]).toEqual(["running", "upcoming", "ended"]);
    expect(statuses).toEqual(
      statuses.toSorted(
        (left, right) =>
          ["running", "upcoming", "ended"].indexOf(left) -
          ["running", "upcoming", "ended"].indexOf(right)
      )
    );
  });

  test("finds events by name, category, rule or the seasonal event's id", () => {
    expect(find("stamina")).toEqual(["Stamina Rush"]);
    expect(find("allied viking")).toEqual(["Vikings - Yggdrasil"]);
    expect(find("heal curse")).toEqual(["Elite Arena"]);
    expect(find("tesla sherlock")).toEqual([
      "Radiant Tesla Takedown",
      "Umbral Tesla Takedown",
    ]);
    expect(find("nothing like this")).toEqual([]);
  });
});
