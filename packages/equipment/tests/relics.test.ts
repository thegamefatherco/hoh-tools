import { describe, expect, test } from "bun:test";

import { CLASS_IDS } from "../src/data.ts";
import {
  RELICS,
  lastRelicStep,
  relicById,
  relicCost,
  relicsForClass,
  relicStepLabel,
} from "../src/relics.ts";
import type { RelicDef } from "../src/relics.ts";

const EPIC = 4;
const LEGENDARY = 5;

const requireRelic = (id: string): RelicDef => {
  const relic = relicById(id);
  if (relic === undefined) {
    throw new Error(`Missing relic ${id}`);
  }
  return relic;
};

describe("relics", () => {
  test("a fresh relic costs nothing", () => {
    for (const relic of RELICS) {
      expect(relicCost(relic, 0)).toEqual({ copies: 0, dust: 0 });
    }
  });

  test("Epic relics cost dust, Legendary ones copies and dust", () => {
    expect(RELICS.length).toBe(48);
    for (const relic of RELICS) {
      const expected = {
        [EPIC]: { copies: 0, dust: 42_250 },
        [LEGENDARY]: { copies: 29, dust: 20_000 },
      }[relic.rarity];
      expect(relicCost(relic, lastRelicStep(relic))).toEqual(
        expected ?? { copies: -1, dust: -1 }
      );
    }
  });

  test("a step costs what the steps before it cost", () => {
    // 100 + 150 dust from level 1 to 3.
    expect(relicCost(requireRelic("Abacus"), 2)).toEqual({
      copies: 0,
      dust: 250,
    });
    // The dust of a Legendary relic is paid from level 10 to 11.
    expect(relicCost(requireRelic("Mjolnir"), 9).dust).toBe(0);
    expect(relicCost(requireRelic("Mjolnir"), 10)).toEqual({
      copies: 11,
      dust: 20_000,
    });
  });

  test("labels tell transcendences from levels", () => {
    const { steps } = requireRelic("Mjolnir");
    expect(steps.map(relicStepLabel).slice(9, 12)).toEqual([
      "Lv 10",
      "Lv 11",
      "Lv 11 · Transcended 1",
    ]);
  });

  test("a class gets its own relics and the open ones", () => {
    for (const classId of CLASS_IDS) {
      const relics = relicsForClass(classId);
      expect(relics.length).toBeGreaterThan(24);
      for (const relic of relics) {
        expect([null, classId]).toContain(relic.class);
      }
    }
  });

  test("every step has a clean text", () => {
    for (const { steps } of RELICS) {
      for (const { ability } of steps) {
        expect(ability).not.toBe("");
        expect(ability).not.toMatch(/[<>{}]/u);
      }
    }
  });

  test("the parts of a text are separate sentences", () => {
    expect(requireRelic("Mjolnir").steps.at(-1)?.ability).toBe(
      "Single DMG: Increases Single DMG of the holder by 7.5%. When defeating an enemy, deals 60% of the excess DMG to the closest enemy, prioritizing Heroes"
    );
  });
});
