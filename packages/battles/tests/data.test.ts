import { describe, expect, test } from "bun:test";

import {
  BATTLES,
  STAGES,
  battleById,
  colorFactor,
  heroBoosts,
  laneOfSlot,
  stageBattle,
  stageById,
  stageLabel,
  unitByRef,
} from "../src/data.ts";
import type { EnemyTuple, Stage } from "../src/data.ts";

const ENEMY_LANE = 2;
const laneOf = (enemy: EnemyTuple): number => enemy[ENEMY_LANE];

const requireStage = (id: string): Stage => {
  const stage = stageById(id);
  if (stage === undefined) {
    throw new Error(`Missing stage ${id}`);
  }
  return stage;
};

describe("battle data", () => {
  test("every stage resolves to battles that exist", () => {
    expect(STAGES.length).toBeGreaterThan(1500);
    for (const stage of STAGES) {
      for (const battleId of Object.values(stage.battles)) {
        expect(
          battleId === undefined ? undefined : battleById(battleId)
        ).toBeDefined();
      }
    }
  });

  test("Hard maps to the _Hard battle where there is one", () => {
    const stage = requireStage("Panganea_7_6");
    expect(stage.battles).toEqual({
      Hard: "Panganea_7_6_Hard",
      Normal: "Panganea_7_6",
    });
    expect(stageBattle(stage, "Hard")?.id).toBe("Panganea_7_6_Hard");
    expect(stageBattle(requireStage("TeslaStormRed_10"), "Hard")?.id).toBe(
      "TeslaStormRed_10"
    );
  });

  test("Fall of Troy is 3 + 3 with class rules", () => {
    const battle = battleById("FallOfTroy_3");
    expect(
      battle?.lanes.map((lane) => lane.slots.map((slot) => slot.classes))
    ).toEqual([
      [["Supporter"], ["SingleStriker"], ["SingleStriker"]],
      [["Manipulator"], ["SingleStriker"], ["SingleStriker"]],
    ]);
    expect(battle?.objective).toBe("time");
    expect(
      battle === undefined ? undefined : laneOfSlot(battle, 4)?.index
    ).toBe(1);
  });

  test("campaign battles have 5 open slots", () => {
    const battle = battleById("VolcanicJungle_5_7");
    expect(battle?.lanes).toHaveLength(1);
    expect(battle?.lanes[0]?.slots.map((slot) => slot.classes)).toEqual([
      [],
      [],
      [],
      [],
      [],
    ]);
  });

  test("enemies map to their lanes", () => {
    const battle = battleById("FallOfTroy_3");
    const lanes = new Set(battle?.waves.flat().map(laneOf));
    expect([...lanes].toSorted()).toEqual([0, 1]);
    const lane0Colors = new Set(
      battle?.waves
        .flat()
        .filter((enemy) => laneOf(enemy) === 0)
        .map(([ref]) => unitByRef(ref)?.color)
    );
    expect([...lane0Colors]).toEqual(["blue"]);
    expect(battle?.weaknesses).toContainEqual({
      lane: 0,
      percent: 0.1,
      share: 1,
      status: "Poison",
    });
  });

  test("labels", () => {
    expect(stageLabel(requireStage("VolcanicJungle_5_7"))).toBe(
      "Volcanic Jungle 5-7"
    );
    expect(stageLabel(requireStage("TeslaStormRed_10"))).toBe(
      "Tesla Storm · Red 10"
    );
    expect(stageLabel(requireStage("FallOfTroy_3"))).toBe(
      "Fall of Troy · Stage 3"
    );
    expect(stageLabel(requireStage("Encounter_0_2_7"))).toBe(
      "Treasure Hunt · Rookie I · Stage 3 · 7"
    );
    expect(stageLabel(requireStage("AncientEgyptDungeon_1_Encounter_8"))).toBe(
      "Ancient Egypt dungeon · Encounter 8"
    );
  });

  test("bosses, boosts, colours", () => {
    expect(battleById("TeslaStormRed_10")?.boss).toBe(true);
    expect(battleById("VolcanicJungle_5_7")?.boss).toBe(false);
    const troy = battleById("FallOfTroy_3");
    if (troy === undefined) {
      throw new Error("Missing FallOfTroy_3");
    }
    expect(heroBoosts(troy, "WilliamTell", 4)).toEqual([]);
    expect(heroBoosts(troy, "WilliamTell", 5)).toHaveLength(2);
    expect(colorFactor("red", "green")).toBe(1.25);
    expect(colorFactor("red", "blue")).toBe(0.75);
    expect(colorFactor("red", "purple")).toBe(1);
  });

  test("hero restrictions", () => {
    const tesla = STAGES.filter((stage) => stage.kind === "teslaStorm");
    expect(tesla).toHaveLength(100);
    for (const stage of tesla) {
      const colors = stageBattle(stage, "Normal")?.requiredColors ?? [];
      expect(colors.map((color) => color.toLowerCase())).toEqual([
        stage.label.split(" ")[0]?.toLowerCase() ?? "",
      ]);
    }
    expect(battleById("EasternValley_6_9_Hard")?.requiredTypes).toEqual([
      "Infantry",
      "Cavalry",
      "HeavyInfantry",
    ]);
  });

  test("every stage has a hero tier list", () => {
    expect(requireStage("TeslaStormRed_10").tierMode).toBe("TeslaStorm");
    expect(requireStage("FallOfTroy_3").tierMode).toBe("FallOfTroy");
    expect(requireStage("Encounter_0_2_7").tierMode).toBe("ATH");
    expect(requireStage("AncientEgyptDungeon_1_Encounter_8").tierMode).toBe(
      "Campaign"
    );
  });

  test("every battle has hero slots", () => {
    for (const battle of BATTLES) {
      expect(battle.lanes.flatMap((lane) => lane.slots).length).toBeGreaterThan(
        0
      );
    }
  });
});
