import { describe, expect, test } from "bun:test";

import { abilityName, unitName } from "../src/names.ts";
import {
  bodyNames,
  recapSquads,
  recapWaves,
  teamTotals,
} from "../src/recap.ts";
import { recordOf } from "./fixture.ts";

test("each wave starts where the last one ended", () => {
  const [first, second] = recapWaves(recordOf("th-no-resolve").details);
  expect(first?.own).toHaveLength(10);
  expect(second?.own.map(({ health }) => health[0])).toEqual(
    first?.own.map(({ health }) => health[1]) as number[]
  );
  // The wave was won: none of its enemies is left.
  expect(first?.enemies.every(({ health }) => health[1] === 0)).toBe(true);
  expect(second?.enemies.every(({ alive }) => alive[1] === 0)).toBe(true);
});

describe("squads", () => {
  const { totals } = recordOf("elite-arena-resolve-after-start").details;
  if (totals === null) {
    throw new Error("The battle has no totals");
  }

  test("are listed by what they dealt, with their share of it", () => {
    const squads = recapSquads(totals.own);
    expect(squads).toHaveLength(5);
    const dealt = squads.map((squad) => squad.dealt);
    expect(dealt).toEqual(dealt.toSorted((left, right) => right - left));
    expect(squads.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1, 5);
    const margaret = squads.find(
      ({ heroId }) => heroId === "MargaretIOfDenmark"
    );
    expect(margaret?.abilities[0]).toEqual({
      count: 18,
      id: "DrakkarFigurehead_10",
    });
    expect(margaret?.support?.name).toBe("Jinete");
  });

  test("add up to what the game counted: one side deals what the other takes", () => {
    const { enemies, own } = teamTotals(totals);
    expect(Math.round(own.dealt)).toBe(157_443);
    expect(Math.round(own.dealt)).toBe(Math.round(enemies.taken));
    expect(Math.round(own.taken)).toBe(Math.round(enemies.dealt));
    expect(own.health).toBeCloseTo(0.686, 3);
  });
});

test("inputs are by heroes that are there", () => {
  const { details } = recordOf("th-no-resolve");
  const names = bodyNames(details);
  const heroes = new Set(
    details.own.map(({ hero }) => unitName(hero?.id ?? ""))
  );
  for (const { bodyId } of details.inputs) {
    expect(heroes.has(names.get(bodyId ?? -1) ?? "")).toBe(true);
  }
});

test("names what the game has no name for by its id", () => {
  expect(abilityName("Hatshepsut_12")).toBe("Thebes' Tranquility");
  expect(abilityName("RhinocerosOfMapungubwe_1_1")).toBe(
    "Rhinoceros of Mapungubwe"
  );
  expect(abilityName("MomentumSurge")).toBe("Momentum Surge");
  expect(unitName("HighMiddleAges_Hohenstaufen_Infantry")).toBe(
    "Hohenstaufen Heavy Infantry"
  );
});
