import { describe, expect, test } from "bun:test";

import {
  SLOT_IDS,
  attributeById,
  heroWeights,
  slotAttributes,
} from "../src/data.ts";
import type { OwnedItem } from "../src/model.ts";
import {
  UNRATED_STAT_ROLL,
  bestBuildScore,
  bestItemScore,
  buildFit,
  buildScore,
  itemFit,
  itemScore,
  rollUnit,
  rolls,
  setBonusScore,
} from "../src/score.ts";
import { FIXTURE_HEROES, FIXTURE_ITEMS } from "./fixture.ts";

const DIGITS = 9;
const FIT_EPSILON = 1e-9;

const potential = (attr: string): number =>
  attributeById(attr)?.potential ?? Number.NaN;

describe("rolls", () => {
  test("an average sub roll counts 1", () => {
    for (const attr of [
      "Attack",
      "AttackBonus",
      "CritChance",
      "MaxHitPoints",
    ]) {
      const attribute = attributeById(attr);
      expect(
        rolls({
          attr,
          calc: attribute?.calc ?? "add",
          source: "sub",
          stat: attribute?.stat ?? "",
          value: potential(attr),
        })
      ).toBeCloseTo(1, DIGITS);
    }
  });

  test("set bonuses use the attribute boosting the same stat the same way", () => {
    expect(rollUnit("Attack", "mul")).toBe(potential("AttackBonus"));
    expect(rollUnit("Attack", "add")).toBe(potential("Attack"));
    expect(rollUnit("AttackSpeed", "add")).toBe(potential("AttackSpeed"));
    expect(rollUnit("BaseDamage", "mul")).toBe(potential("BaseDamageBonus"));
    expect(rollUnit("SingleTargetDamageAmp", "add")).toBe(UNRATED_STAT_ROLL);
    expect(rollUnit("Evasion", "add")).toBe(UNRATED_STAT_ROLL);
  });

  test("set bonus scores", () => {
    // Countess: BurnDamageAmp +7.5% (unrated) and Attack +5% (an AttackBonus roll).
    const countess = setBonusScore("Countess", { Attack: 1, BurnDamageAmp: 2 });
    expect(countess).toBeCloseTo(
      0.05 / potential("AttackBonus") + (2 * 0.075) / UNRATED_STAT_ROLL,
      3
    );
    // Maori: AttackSpeed +0.075/s, flat, like the AttackSpeed sub.
    expect(setBonusScore("Maori", { AttackSpeed: 1 })).toBeCloseTo(
      0.075 / potential("AttackSpeed"),
      3
    );
    // HornedKing lowers Basic Attack damage taken: a positive weight rewards it.
    expect(
      setBonusScore("HornedKing", { BasicAttackDamageTakenAmp: 1 })
    ).toBeCloseTo(0.075 / UNRATED_STAT_ROLL, 3);
  });
});

describe("item scores", () => {
  const weights = { Attack: 2, CritDamage: 0.5 };
  const item: OwnedItem = {
    heroId: null,
    id: "1",
    level: 1,
    main: "CritDamage",
    rarity: 5,
    set: "Warrior",
    slot: "Ring",
    subs: [
      {
        attr: "AttackBonus",
        rolled:
          potential("AttackBonus") /
          (attributeById("AttackBonus")?.subMax ?? 1),
        unlockAt: 4,
        unlocked: true,
      },
      { attr: "Defense", rolled: 1, unlockAt: 8, unlocked: true },
    ],
  };

  test("weight × rolls, summed", () => {
    // Main CritDamage 0.0225 at level 1; AttackBonus sub one average roll; Defense weight 0.
    expect(itemScore(item, weights, "current")).toBeCloseTo(
      (0.5 * 0.0225) / potential("CritDamage") + 2,
      DIGITS
    );
  });

  test("the best possible item has fit 1", () => {
    const attackOnly = { Attack: 1 };
    const { main, sub: subAttrs } = slotAttributes("Ring");
    expect(main).toContain("AttackBonus");
    // For an Attack-only hero: a max-level AttackBonus main, the Attack sub, any three others.
    const others = subAttrs.filter(
      (attr) => attr !== "AttackBonus" && attr !== "Attack"
    );
    const bestRing: OwnedItem = {
      ...item,
      level: 16,
      main: "AttackBonus",
      subs: ["Attack", ...others.slice(0, 3)].map((attr) => ({
        attr,
        rolled: 0,
        unlockAt: 4,
        unlocked: false,
      })),
    };
    expect(bestItemScore(attackOnly, "Ring")).toBeCloseTo(
      0.09 / potential("AttackBonus") + 1,
      DIGITS
    );
    expect(itemFit(bestRing, attackOnly, "potential")).toBeCloseTo(1, DIGITS);
  });

  test("fits stay within [0, 1] for every fixture item and hero", () => {
    for (const hero of FIXTURE_HEROES) {
      const heroW = heroWeights(hero);
      for (const owned of FIXTURE_ITEMS) {
        const fit = itemFit(owned, heroW, "potential");
        expect(fit).toBeGreaterThanOrEqual(0);
        expect(fit).toBeLessThanOrEqual(1 + FIT_EPSILON);
        expect(itemFit(owned, heroW, "current")).toBeLessThanOrEqual(
          fit + FIT_EPSILON
        );
      }
    }
  });
});

describe("build scores", () => {
  test("a full Hunter armament earns the set bonus once", () => {
    const base = { heroId: null, level: 1, rarity: 2, set: "Hunter", subs: [] };
    const hand: OwnedItem = { ...base, id: "h", main: "Attack", slot: "Hand" };
    const garment: OwnedItem = {
      ...base,
      id: "g",
      main: "Defense",
      slot: "Garment",
    };
    const weights = { Attack: 1 };
    expect(buildScore([hand, garment], weights, "current")).toBeCloseTo(
      itemScore(hand, weights, "current") + 15 / potential("Attack"),
      DIGITS
    );
  });

  test("build fit is over the five best items and the best set bonuses", () => {
    const weights = heroWeights({ id: "HuaMulan", starUpId: null });
    let items = 0;
    for (const slot of SLOT_IDS) {
      items += bestItemScore(weights, slot);
    }
    expect(bestBuildScore(weights)).toBeGreaterThan(items);
    expect(buildFit(bestBuildScore(weights), weights)).toBeCloseTo(1, DIGITS);
  });
});
