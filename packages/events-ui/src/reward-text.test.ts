import { describe, expect, test } from "bun:test";

import { REWARD_DATA } from "@hoh-tools/gamedata/rewards";

import { toCalendarEvent } from "./event-model.ts";
import { guaranteeText, portalChanges } from "./portal-model.ts";
import type { PortalChanges } from "./portal-model.ts";
import { rewardsText } from "./reward-text.ts";
import type { RewardContext } from "./reward-text.ts";
import { loadSampleListing } from "./sample-events.ts";

const { events, profile } = await loadSampleListing();
const CONTEXT: RewardContext = {
  ...profile,
  running: ["Event_VictorianSherlock_1"],
};
const UNKNOWN: RewardContext = { age: null, running: [], tier: null };

/** What an id without a name looks like. */
const RAW_ID = /[a-z][A-Z]|_|DTO|Dac|undefined/u;

const changesOf = (definitionId: string): PortalChanges => {
  const event = events.find((entry) => entry.definitionId === definitionId);
  const changes =
    event === undefined ? null : portalChanges(toCalendarEvent(event));
  if (changes === null) {
    throw new Error(`${definitionId} doesn't change the portals`);
  }
  return changes;
};

describe("rewards", () => {
  test("every milestone of the sample has words", () => {
    const texts = events
      .flatMap(({ milestones = [] }) => milestones)
      .flatMap(({ steps }) => steps)
      .flatMap(({ premium = [], rewards }) => [rewards, premium])
      .filter((rewards) => rewards.length > 0)
      .map((rewards) => rewardsText(rewards, CONTEXT));
    expect(texts.length).toBeGreaterThan(200);
    expect(texts.filter((text) => RAW_ID.test(text))).toEqual([]);
  });

  test("amounts, by age where they depend on it", () => {
    const chits = { amount: 600, id: "event_diogenes_chits" };
    expect(rewardsText([{ ...chits, kind: "resource" }], CONTEXT)).toBe(
      "600 Diogenes Chits"
    );
    const crests = {
      amount: 1,
      id: "Dac_TeslaCrests_Purple_10",
      kind: "dynamic" as const,
    };
    expect(rewardsText([crests], CONTEXT)).toBe("5 Superior Purple Crest");
    const stoneAge = { ...CONTEXT, age: "age.StoneAge" };
    expect(rewardsText([crests], stoneAge)).toStartWith("10 ");
    // Without the player's age there is no telling how many.
    expect(rewardsText([crests], UNKNOWN)).not.toMatch(/\d/u);
  });

  test("expansions add up, and a chest lists what it can hold", () => {
    expect(
      rewardsText(
        [
          { amount: 5, kind: "expansions" },
          { amount: 1, kind: "expansions" },
        ],
        CONTEXT
      )
    ).toBe("6 expansions");
    const options = ["AdaLovelace", "Achilles", "Circe", "Dracula"].map(
      (id) => [{ id, kind: "hero" as const }]
    );
    expect(rewardsText([{ kind: "chest", options }], CONTEXT)).toBe(
      "one of Ada Lovelace / Achilles / Circe / 1 other"
    );
  });
});

describe("portals", () => {
  test("an active promotion shows the chances of its portal", () => {
    const changes = changesOf("SingleHeroRateUp_AlexanderTheGreat");
    expect(changes).toMatchObject({ description: null, isPending: false });
    expect(changes.portals).toEqual([
      {
        cost: "rift_token_common",
        name: "Time Portal",
        odds: [
          [2, 58.5],
          [3, 35],
          [4, 6],
          [5, 0.5],
        ],
        pity: 200,
      },
    ]);
  });

  test("an upcoming one waits for its chances", () => {
    const changes = changesOf("EventCity_Vikings_Yggdrasil");
    expect(changes.isPending).toBe(true);
    expect(changes.portals.map(({ name }) => name)).toEqual([
      REWARD_DATA.portals.Vikings?.name ?? "",
    ]);
  });

  test("the best portal for points comes first, each name once", () => {
    const { pullPoints } = changesOf(
      "MilestoneEvent_VictorianSherlock_1_RallyOfHeroes_1"
    );
    expect(pullPoints[0]).toEqual({
      names: ["Legendary Time Portal"],
      points: 200,
    });
    expect(pullPoints.map(({ points }) => points)).toEqual([200, 50, 15, 10]);
    expect(pullPoints[1]?.names).toEqual(["Arcane Time Portal"]);
  });

  test("the guarantee counts what isn't featured", () => {
    const [promotion] = changesOf("EventCity_Arabia_Petra").promotions;
    if (promotion === undefined) {
      throw new Error("The sample has no promotion");
    }
    expect(guaranteeText(promotion)).toStartWith("If the first hero");
    expect(guaranteeText({ ...promotion, guaranteedAfter: 2 })).toStartWith(
      "After 2 heroes"
    );
    expect(guaranteeText({ ...promotion, guaranteedAfter: 0 })).toBeNull();
  });
});

test("the game's own words stand in for a promotion's chances", () => {
  const event = events.find(
    ({ definitionId }) => definitionId === "SingleHeroRateUp_AlexanderTheGreat"
  );
  if (event === undefined) {
    throw new Error("The sample has no promotion");
  }
  const upcoming = (event.promotions ?? []).map((promotion) => ({
    ...promotion,
    isActive: false,
  }));
  const changes = portalChanges(
    toCalendarEvent({ ...event, promotions: upcoming })
  );
  expect(changes?.description).toContain("x10 chance");
});
