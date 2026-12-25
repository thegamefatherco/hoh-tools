import { describe, expect, test } from "bun:test";

import { battleById } from "../src/data.ts";
import type { Battle } from "../src/data.ts";
import { FACTOR_IDS, encounterProfile, tuneWeights } from "../src/tuning.ts";
import type { EncounterProfile } from "../src/tuning.ts";

const WEIGHTS = {
  AoeDamageAmp: 1,
  Attack: 1.5,
  BurnDamageAmp: 0.5,
  Defense: 0.6,
  DotDamageAmp: 0.4,
  InitialFocusInSecondsBonus: 3,
  MaxHitPoints: 0.7,
  SingleTargetDamageAmp: 1,
};

const PROFILE: EncounterProfile = {
  boss: false,
  colorShares: {},
  lane: 0,
  objective: "survive",
  squadsPerWave: 4,
  waves: 1,
  weaknesses: [],
};

const requireBattle = (id: string): Battle => {
  const battle = battleById(id);
  if (battle === undefined) {
    throw new Error(`Missing battle ${id}`);
  }
  return battle;
};

describe("encounter tuning", () => {
  test("a neutral encounter changes nothing", () => {
    const tuned = tuneWeights(WEIGHTS, "red", PROFILE);
    expect(tuned.factors).toEqual([]);
    expect(tuned.weights).toEqual(WEIGHTS);
  });

  test("with every factor off, weights are unchanged", () => {
    const profile = encounterProfile(requireBattle("FallOfTroy_3"), 0);
    const tuned = tuneWeights(WEIGHTS, "red", profile, new Set(FACTOR_IDS));
    expect(tuned.factors.length).toBeGreaterThan(0);
    expect(tuned.weights).toEqual(WEIGHTS);
  });

  test("a boss raises single target and lowers AoE", () => {
    const { weights } = tuneWeights(WEIGHTS, "", { ...PROFILE, boss: true });
    expect(weights.SingleTargetDamageAmp).toBeGreaterThan(1);
    expect(weights.AoeDamageAmp).toBeLessThan(1);
  });

  test("many squads raise AoE", () => {
    const { weights } = tuneWeights(WEIGHTS, "", {
      ...PROFILE,
      squadsPerWave: 8,
    });
    expect(weights.AoeDamageAmp).toBeGreaterThan(1);
    expect(weights.SingleTargetDamageAmp).toBeLessThan(1);
  });

  test("a Burn weakness raises the burn amps", () => {
    const { factors, weights } = tuneWeights(WEIGHTS, "", {
      ...PROFILE,
      weaknesses: [{ percent: 0.4, share: 1, status: "Burn" }],
    });
    expect(weights.BurnDamageAmp).toBeCloseTo(0.5 * 1.4);
    expect(weights.DotDamageAmp).toBeCloseTo(0.4 * 1.4);
    expect(factors.map((factor) => factor.id)).toEqual(["weakness"]);
  });

  test("enemies that hit 1.25x raise survival", () => {
    // Blue deals 1.25x to red; a red hero deals 0.75x to blue.
    const { weights } = tuneWeights(WEIGHTS, "red", {
      ...PROFILE,
      colorShares: { blue: 1 },
    });
    expect(weights.Defense).toBeCloseTo(0.6 * 1.25);
    expect(weights.MaxHitPoints).toBeCloseTo(0.7 * 1.25);
    expect(weights.Attack).toBeCloseTo(1.5 * 0.75);
  });

  test("more waves raise survival and lower starting focus", () => {
    const { weights } = tuneWeights(WEIGHTS, "", { ...PROFILE, waves: 3 });
    expect(weights.Defense).toBeCloseTo(0.6 * 1.3);
    expect(weights.InitialFocusInSecondsBonus).toBeCloseTo(3 * (0.5 + 0.5 / 3));
  });

  test("zero and missing weights stay as they are", () => {
    const { weights } = tuneWeights({ Attack: 0, Defense: 1 }, "red", {
      ...PROFILE,
      boss: true,
      colorShares: { green: 1 },
      objective: "time",
      waves: 3,
    });
    expect(weights.Attack).toBe(0);
    expect(weights.SingleTargetDamageAmp).toBeUndefined();
  });

  test("profiles of real battles", () => {
    const troy0 = encounterProfile(requireBattle("FallOfTroy_3"), 0);
    expect(troy0.colorShares).toEqual({ blue: 1 });
    expect(troy0.weaknesses).toEqual([
      { percent: 0.1, share: 1, status: "Poison" },
    ]);
    expect(troy0.objective).toBe("time");

    const siege = encounterProfile(requireBattle("SiegeOfOrleans_5"), 0);
    expect(siege.squadsPerWave).toBe(0);
    expect(Object.keys(siege.colorShares).length).toBeGreaterThan(0);

    const jungle = encounterProfile(requireBattle("VolcanicJungle_5_7"), 0);
    expect(jungle.waves).toBe(2);
    expect(jungle.squadsPerWave).toBeGreaterThan(5);
  });
});
