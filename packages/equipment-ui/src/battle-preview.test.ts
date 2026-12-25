import { describe, expect, test } from "bun:test";

import { STAGES, battleById, stageById } from "@hoh-tools/battles/data";
import type { Stage } from "@hoh-tools/battles/data";

import { stagePreview, summarizeWaves } from "./battle-preview.ts";

const MAX_COLORS = 3;

const requireStage = (id: string): Stage => {
  const stage = stageById(id);
  if (stage === undefined) {
    throw new Error(`Missing stage ${id}`);
  }
  return stage;
};

describe("stagePreview", () => {
  test("summarises the Normal battle of a campaign stage", () => {
    const stage = requireStage("DesertDelta_1_1");
    const battle = battleById(stage.battles.Normal ?? "");
    const preview = stagePreview(stage);
    expect(battle).toBeDefined();
    expect(preview).not.toBeNull();
    expect(preview?.waves).toBe(battle?.waves.length);
    expect(preview?.lanes).toBe(battle?.lanes.length);
    expect(preview?.objective).toBe(battle?.objective);
    expect(preview?.hard).toBe(true);
  });

  test("levels span every wave's fighting squads", () => {
    const stage = requireStage("DesertDelta_1_1");
    const battle = battleById(stage.battles.Normal ?? "");
    if (battle === undefined) {
      throw new Error("Missing battle");
    }
    const levels = battle.lanes.flatMap((lane) =>
      summarizeWaves(battle, lane.index)
        .filter((wave) => wave.squads > 0)
        .flatMap((wave) => wave.levels)
    );
    expect(stagePreview(stage)?.levels).toEqual([
      Math.min(...levels),
      Math.max(...levels),
    ]);
  });

  test("is cached per stage", () => {
    const stage = requireStage("DesertDelta_1_1");
    expect(stagePreview(stage)).toBe(stagePreview(stage));
  });

  test("every stage has a preview with at most three colours", () => {
    for (const stage of STAGES) {
      const preview = stagePreview(stage);
      expect(preview).not.toBeNull();
      expect(preview?.colors.length ?? 0).toBeLessThanOrEqual(MAX_COLORS);
      expect(preview?.waves ?? 0).toBeGreaterThan(0);
    }
  });

  test("non-campaign stages have no Hard battle", () => {
    const stage = STAGES.find((entry) => entry.kind === "dungeon");
    expect(stage).toBeDefined();
    if (stage !== undefined) {
      expect(stagePreview(stage)?.hard).toBe(false);
    }
  });
});
