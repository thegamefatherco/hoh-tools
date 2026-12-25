import { describe, expect, test } from "bun:test";

import { heroWeights } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";

import {
  applyStatLevels,
  parseStatPriorities,
  recommendedStats,
  resetHeroStats,
  setStatLevel,
} from "./stat-priorities.ts";

const ACHILLES: OwnedHero = {
  ascension: 0,
  awakening: 0,
  id: "Achilles",
  level: 1,
  starUpId: null,
};

test("recommendedStats: the game's points, highest first, none without points", () => {
  const stats = recommendedStats(ACHILLES);
  const weights = heroWeights(ACHILLES);
  expect(stats.slice(0, 2).map(({ stat }) => stat)).toEqual([
    "InitialFocusInSecondsBonus",
    "BaseDamage",
  ]);
  const points = stats.map((entry) => entry.points);
  expect(points).toEqual(points.toSorted((left, right) => right - left));
  for (const entry of stats) {
    expect(entry.points).toBe(weights[entry.stat] ?? 0);
  }
  expect(weights.BurnDamageAmp).toBe(0);
  expect(stats.map(({ stat }) => stat)).not.toContain("BurnDamageAmp");
});

describe("applyStatLevels", () => {
  const weights = { Attack: 2, Defense: 1, Evasion: 3, MaxHitPoints: 4 };

  test("scales the changed stats and leaves the original alone", () => {
    const original = { ...weights };
    expect(
      applyStatLevels(weights, {
        Attack: "top",
        Defense: "high",
        Evasion: "ignore",
        MaxHitPoints: "low",
      })
    ).toEqual({ Attack: 8, Defense: 2, Evasion: 0, MaxHitPoints: 2 });
    expect(weights).toEqual(original);
  });

  test("no levels: the game's points", () => {
    expect(applyStatLevels(weights, {})).toEqual(weights);
  });
});

test("setStatLevel and resetHeroStats keep only what differs from the game", () => {
  const one = setStatLevel({}, "Achilles", "Attack", "top");
  const two = setStatLevel(one, "Odysseus", "Defense", "ignore");
  expect(two).toEqual({
    Achilles: { Attack: "top" },
    Odysseus: { Defense: "ignore" },
  });
  expect(setStatLevel(two, "Achilles", "Attack", "normal")).toEqual({
    Odysseus: { Defense: "ignore" },
  });
  expect(resetHeroStats(two, "Odysseus")).toEqual(one);
  expect(one).toEqual({ Achilles: { Attack: "top" } });
});

test("parseStatPriorities drops what it does not know", () => {
  expect(parseStatPriorities(null)).toEqual({});
  expect(parseStatPriorities(["Achilles"])).toEqual({});
  expect(
    parseStatPriorities({
      Achilles: {
        Attack: "high",
        BaseDamage: "normal",
        Defense: "huge",
        Evasion: 4,
        Luck: "top",
      },
      Nobody: { Attack: "top" },
      Odysseus: "top",
    })
  ).toEqual({ Achilles: { Attack: "high" } });
});
