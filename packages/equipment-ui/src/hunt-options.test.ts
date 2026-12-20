import { describe, expect, test } from "bun:test";

import { HUNT_TIERS } from "@hoh-tools/battles/data";
import { heroName } from "@hoh-tools/equipment/data";

import { huntBattles } from "./hunt-model.ts";
import {
  demandText,
  FOLLOW,
  groupStarts,
  summarizeTier,
} from "./hunt-options.ts";

const [tier] = HUNT_TIERS;
if (tier === undefined) {
  throw new Error("The game data has no Treasure Hunt tier");
}
const battles = huntBattles(tier);

describe("summarizeTier", () => {
  test("counts every encounter once, as a battle or a shrine", () => {
    const { battles: fights, shrines, stages } = summarizeTier(tier);
    expect(fights).toBe(battles.length);
    expect(fights + shrines).toBe(tier.stages.flat().length);
    expect(stages).toBe(tier.stages.length);
  });
});

describe("groupStarts", () => {
  test("lists following the game first, then every battle by stage", () => {
    const groups = groupStarts(battles, "Where you are", "");
    expect(groups[0]).toEqual({ items: [FOLLOW], value: "" });
    expect(groups.slice(1).map((group) => group.value)).toEqual(
      tier.stages.map((_stage, index) => `Stage ${index + 1}`)
    );
    expect(groups.slice(1).flatMap((group) => group.items)).toEqual(battles);
  });

  test("finds a battle by its number and by its enemy heroes", () => {
    const byNumber = groupStarts(battles, "Where you are", "stage 1-2");
    expect(byNumber[0]?.items[0]).toMatchObject({
      encounter: 2,
      stage: 0,
    });
    const guarded = battles.find((battle) => battle.enemyHeroes.length > 0);
    if (guarded !== undefined) {
      const name = heroName(guarded.enemyHeroes[0] ?? "");
      expect(
        groupStarts(battles, "Where you are", name).flatMap(
          (group) => group.items
        )
      ).toContain(guarded);
    }
    expect(groupStarts(battles, "Where you are", "nothing at all")).toEqual([]);
  });
});

test("demandText", () => {
  expect(demandText(1.26)).toBe("1.3× average");
});
