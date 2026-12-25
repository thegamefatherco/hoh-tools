import { describe, expect, test } from "bun:test";

import { BATTLES, battleById } from "@hoh-tools/battles/data";
import type { Battle } from "@hoh-tools/battles/data";
import { heroById, heroWeights } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";
import { buildScore } from "@hoh-tools/equipment/score";

import {
  FIXTURE_HEROES,
  FIXTURE_ITEMS,
} from "../../equipment/tests/fixture.ts";
import { recommendedStats } from "./stat-priorities.ts";
import type { StatLevels } from "./stat-priorities.ts";
import {
  EMPTY_SETUP,
  allowedIn,
  allowedInBattle,
  matchesSearch,
  parseSetup,
  pickableHeroes,
  planTeam,
  setSlot,
  setupBattle,
  tunedMembers,
  validPicks,
  withSuggested,
} from "./team-model.ts";

const hero = (id: string): OwnedHero => ({
  ascension: 0,
  awakening: 0,
  id,
  level: 1,
  starUpId: null,
});

const requireBattle = (id: string): Battle => {
  const battle = battleById(id);
  if (battle === undefined) {
    throw new Error(`Missing battle ${id}`);
  }
  return battle;
};

describe("parseSetup", () => {
  test("falls back to defaults for junk", () => {
    expect(parseSetup(null)).toEqual(EMPTY_SETUP);
    expect(parseSetup("x")).toEqual(EMPTY_SETUP);
    expect(
      parseSetup({
        allowTaking: "yes",
        difficulty: "Brutal",
        disabled: ["color", "nope", 3],
        mode: "potential",
        slots: { 0: { heroId: "Odysseus", priority: 7 }, 1: { heroId: 4 } },
        stageId: "NoSuchStage",
      })
    ).toEqual({
      ...EMPTY_SETUP,
      disabled: ["color"],
      mode: "potential",
      slots: { 0: { heroId: "Odysseus", priority: 1 } },
    });
  });

  test("round-trips a saved setup", () => {
    const setup = {
      allowTaking: false,
      balanced: false,
      difficulty: "Hard" as const,
      disabled: ["waves" as const],
      keepPlaced: true,
      mode: "current" as const,
      slots: { 2: { heroId: "Odysseus", priority: 2 } },
      stageId: "Panganea_7_6",
      statPriorities: { Odysseus: { Attack: "top" as const } },
    };
    expect(parseSetup(structuredClone(setup))).toEqual(setup);
    expect(setupBattle(setup)?.id).toBe("Panganea_7_6_Hard");
  });
});

describe("slots", () => {
  const troy = requireBattle("FallOfTroy_3");

  test("class rules", () => {
    const open = { ...troy, requiredClasses: [], requiredColors: [] };
    const slot = (classes: string[]) => ({ classes, id: 0 });
    expect(allowedIn("Odysseus", open, slot([]))).toBe(true);
    expect(allowedIn("Odysseus", open, slot(["SingleStriker"]))).toBe(true);
    expect(allowedIn("Odysseus", open, slot(["Healer"]))).toBe(false);
  });

  test("battle rules: classes, colours and unit types", () => {
    const blue = requireBattle("TeslaStormBlue_1");
    expect(allowedInBattle("WilliamTell", blue)).toBe(true);
    expect(allowedInBattle("Leonidas", blue)).toBe(false);
    const open = { ...blue, requiredColors: [] };
    const type = heroById("Leonidas")?.unitType ?? "";
    expect(allowedInBattle("Leonidas", open)).toBe(true);
    expect(
      allowedInBattle("Leonidas", { ...open, requiredTypes: [type] })
    ).toBe(true);
    expect(
      allowedInBattle("Leonidas", { ...open, requiredTypes: ["Nothing"] })
    ).toBe(false);
    expect(
      allowedInBattle("Leonidas", { ...open, requiredClasses: ["Healer"] })
    ).toBe(false);
  });

  test("every suggested hero may enter the battle", () => {
    for (const battle of BATTLES) {
      for (const heroId of battle.suggested) {
        expect([battle.id, heroId, allowedInBattle(heroId, battle)]).toEqual([
          battle.id,
          heroId,
          true,
        ]);
      }
    }
  });

  test("drops picks that break the rules", () => {
    const owned = new Set(["Odysseus", "Achilles"]);
    const picks = validPicks(
      troy,
      {
        ...EMPTY_SETUP,
        slots: {
          // Slot 0 takes Supporters only.
          0: { heroId: "Odysseus", priority: 1 },
          1: { heroId: "Odysseus", priority: 1 },
          // The same hero twice keeps the first.
          2: { heroId: "Odysseus", priority: 1 },
          // Not owned.
          4: { heroId: "Hector", priority: 1 },
          9: { heroId: "Achilles", priority: 1 },
        },
      },
      owned
    );
    expect([...picks.keys()]).toEqual([1]);
  });

  test("suggested heroes fill free slots their class fits", () => {
    const owned = new Set(troy.suggested);
    const slots = withSuggested(troy, EMPTY_SETUP, owned);
    const placed = Object.values(slots).map((pick) => pick.heroId);
    expect(new Set(placed).size).toBe(placed.length);
    for (const [slotId, pick] of Object.entries(slots)) {
      const slot = troy.lanes
        .flatMap((lane) => lane.slots)
        .find((candidate) => String(candidate.id) === slotId);
      expect(slot !== undefined && allowedIn(pick.heroId, troy, slot)).toBe(
        true
      );
    }
  });
});

describe("tunedMembers", () => {
  test("each hero is tuned for their own lane", () => {
    const troy = requireBattle("FallOfTroy_3");
    const members = tunedMembers(
      troy,
      {
        ...EMPTY_SETUP,
        slots: {
          1: { heroId: "Odysseus", priority: 1 },
          4: { heroId: "Achilles", priority: 2 },
        },
      },
      [hero("Odysseus"), hero("Achilles")]
    );
    expect(members.map((entry) => [entry.hero.id, entry.lane])).toEqual([
      ["Odysseus", 0],
      ["Achilles", 1],
    ]);
    expect(members[1]?.member.priority).toBe(2);
    // Lane 1 is weak to Bleed, lane 0 to Poison: both raise DoT amps when the hero has them.
    for (const entry of members) {
      expect(entry.factors.map((factor) => factor.id)).toContain("objective");
    }
  });

  test("switching every factor off leaves the game's weights", () => {
    const color = heroById("Odysseus")?.color ?? "";
    const storm = `TeslaStorm${color.charAt(0).toUpperCase()}${color.slice(1)}_10`;
    const members = tunedMembers(
      requireBattle(storm),
      {
        ...EMPTY_SETUP,
        disabled: ["targets", "color", "waves", "weakness", "objective"],
        slots: { 0: { heroId: "Odysseus", priority: 1 } },
      },
      [hero("Odysseus")]
    );
    expect(members[0]?.member.weights).toEqual(heroWeights(hero("Odysseus")));
  });
});

describe("stat priorities", () => {
  const battle = requireBattle("FallOfTroy_3");
  const slots = {
    1: { heroId: "Odysseus", priority: 1 },
    4: { heroId: "Achilles", priority: 1 },
  };
  const heroes = [hero("Odysseus"), hero("Achilles")];

  test("a level scales that hero's stat, on top of the encounter's tuning", () => {
    const setup = { ...EMPTY_SETUP, slots };
    const [odysseus, achilles] = tunedMembers(battle, setup, heroes);
    const [sameOdysseus, changed] = tunedMembers(
      battle,
      {
        ...setup,
        statPriorities: { Achilles: { Attack: "top", Evasion: "ignore" } },
      },
      heroes
    );
    const before = achilles?.member.weights ?? {};
    expect(before.Attack).toBeGreaterThan(0);
    expect(changed?.member.weights.Attack).toBeCloseTo(
      (before.Attack ?? 0) * 4
    );
    expect(changed?.member.weights.Evasion).toBe(0);
    expect(changed?.member.weights.Defense).toBe(before.Defense ?? 0);
    expect(sameOdysseus?.member.weights).toEqual(
      odysseus?.member.weights ?? {}
    );
  });

  // A battle without class or colour rules, so any hero of the fixture fits.
  const open = {
    ...battle,
    requiredClasses: [],
    requiredColors: [],
    requiredTypes: [],
  };
  const slotId = open.lanes[0]?.slots[0]?.id ?? 0;
  const anySlot = {
    ...open,
    lanes: open.lanes.map((lane) => ({
      ...lane,
      slots: lane.slots.map((slot) => ({ ...slot, classes: [] })),
    })),
  };
  const gearFor = (owned: OwnedHero, levels: StatLevels) => {
    const setup = {
      ...EMPTY_SETUP,
      slots: { [slotId]: { heroId: owned.id, priority: 1 } },
      statPriorities: { [owned.id]: levels },
    };
    const members = tunedMembers(anySlot, setup, [owned]);
    expect(members).toHaveLength(1);
    return planTeam(members, FIXTURE_ITEMS, setup).members[0]?.build;
  };

  test("ignoring all but one stat gets the most of it", () => {
    for (const owned of pickableHeroes(FIXTURE_HEROES).slice(0, 3)) {
      const stats = recommendedStats(owned);
      const ignored = Object.fromEntries(
        stats.map(({ stat }) => [stat, "ignore" as const])
      );
      for (const stat of ["Attack", "Defense", "CritChance"]) {
        const amount = (levels: StatLevels): number =>
          buildScore(
            gearFor(owned, levels)?.items ?? [],
            { [stat]: 1 },
            "current"
          );
        const most = amount({ ...ignored, [stat]: "top" });
        expect(most).toBeGreaterThan(0);
        expect(most).toBeGreaterThanOrEqual(amount({}) - 1e-9);
      }
      expect(gearFor(owned, ignored)?.items).toEqual([]);
    }
  });
});

test("setSlot places and empties slots", () => {
  const placed = setSlot(EMPTY_SETUP, 3, { heroId: "Odysseus", priority: 2 });
  expect(placed.slots).toEqual({ 3: { heroId: "Odysseus", priority: 2 } });
  expect(setSlot(placed, 3, null).slots).toEqual({});
  expect(EMPTY_SETUP.slots).toEqual({});
});

test("matchesSearch", () => {
  expect(
    matchesSearch("Treasure Hunt · Rookie I · Stage 3", "rook stage 3")
  ).toBe(true);
  expect(matchesSearch("Panganea 7-6", "jungle")).toBe(false);
  expect(matchesSearch("anything", "  ")).toBe(true);
});
