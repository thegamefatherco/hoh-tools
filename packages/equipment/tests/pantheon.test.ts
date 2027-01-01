import { describe, expect, test } from "bun:test";

import { CLASS_IDS, HEROES, STAR_UPS } from "../src/data.ts";
import {
  highestLevel,
  layerBlock,
  layerPicks,
  layerSides,
  maxStars,
  pantheonCost,
  pantheonTree,
  setNodeLevel,
} from "../src/pantheon.ts";
import type { PantheonLayer, PantheonPicks } from "../src/pantheon.ts";

const MAX_LEVEL = 10;

const heroWith = (stars: number, classId?: string): string => {
  const hero = HEROES.find(
    ({ class: heroClass, id }) =>
      maxStars(id) === stars && (classId ?? heroClass) === heroClass
  );
  if (hero === undefined) {
    throw new Error(`No hero with ${stars} stars`);
  }
  return hero.id;
};

const layerAt = (heroId: string, index: number): PantheonLayer => {
  const layer = pantheonTree(heroId).find((entry) => entry.index === index);
  if (layer === undefined) {
    throw new Error(`No layer ${index}`);
  }
  return layer;
};

/** Picks every node as far as the game allows, first layer first. */
const pickAll = (heroId: string): PantheonPicks => {
  let picks: PantheonPicks = {};
  for (const { nodes } of pantheonTree(heroId)) {
    for (const { id } of nodes) {
      picks = setNodeLevel(heroId, picks, id, MAX_LEVEL);
    }
  }
  return picks;
};

/** The deepest layer a hero can pick from. */
const deepest = (heroId: string): number =>
  Math.max(
    ...pantheonTree(heroId)
      .filter((layer) => layerPicks(layer, pickAll(heroId)) > 0)
      .map(({ index }) => index)
  );

/** Node names left and right of the middle, layer by layer. */
const sides = (heroId: string) =>
  pantheonTree(heroId).map((layer) => {
    const { left, right } = layerSides(layer);
    return [left.map(({ name }) => name), right.map(({ name }) => name)];
  });

describe("pantheon", () => {
  test("a full tree costs the same for every class", () => {
    for (const classId of CLASS_IDS) {
      const heroId = heroWith(5, classId);
      expect(pantheonCost(heroId, pickAll(heroId))).toEqual([
        { amount: 220, resource: "orichalcum_shard" },
        { amount: 90, resource: "orichalcum_ore" },
        {
          amount: 66,
          resource: `orichalcum_ingot_${classId.toLowerCase()}`,
        },
      ]);
    }
  });

  test("a third node of a layer is refused until one is removed", () => {
    const heroId = heroWith(5);
    const [first, second, third] = layerAt(heroId, 1).nodes.map(({ id }) => id);
    let picks = setNodeLevel(heroId, {}, first ?? "", 1);
    picks = setNodeLevel(heroId, picks, second ?? "", 1);
    expect(highestLevel(heroId, picks, third ?? "")).toBe(0);
    expect(setNodeLevel(heroId, picks, third ?? "", 1)).toEqual(picks);
    picks = setNodeLevel(heroId, picks, first ?? "", 0);
    expect(setNodeLevel(heroId, picks, third ?? "", 1)).toEqual({
      [second ?? ""]: 1,
      [third ?? ""]: 1,
    });
  });

  test("a layer waits for two nodes before it, and keeps its picks after", () => {
    const heroId = heroWith(5);
    const second = layerAt(heroId, 2);
    expect(layerBlock(heroId, second, {})).toEqual({
      layer: 1,
      missing: 2,
      reason: "before",
    });
    const all = pickAll(heroId);
    const removed = layerAt(heroId, 1).nodes[0]?.id ?? "";
    const picks = setNodeLevel(heroId, all, removed, 0);
    expect(layerPicks(second, picks)).toBe(2);
    expect(layerBlock(heroId, second, picks)).toEqual({
      layer: 1,
      missing: 1,
      reason: "before",
    });
  });

  test("stars decide how deep a hero can go", () => {
    expect([2, 3, 4, 5].map((stars) => deepest(heroWith(stars)))).toEqual([
      3, 4, 5, 6,
    ]);
  });

  test("starring up counts, and keeps the hero's class", () => {
    expect(HEROES.find(({ id }) => id === "WilliamTell")?.rarity).toBeLessThan(
      5
    );
    expect(maxStars("WilliamTell")).toBe(5);
    for (const starUp of STAR_UPS) {
      const hero = HEROES.find(
        ({ id }) => starUp.id === `${id}Legendary` || starUp.id === `${id}Epic`
      );
      expect(hero?.class).toBe(starUp.class);
    }
  });

  test("nodes stand where the game places them", () => {
    // Read off the game's own tree of a Healer, layers 1 to 5.
    expect(sides(heroWith(5, "Healer"))).toEqual([
      [
        ["Vital Initiation", "Mending Touch"],
        ["Savage Power", "Iron Skin"],
      ],
      [
        ["Vitality", "Mending Grace"],
        ["Shieldward", "Phantom Step"],
      ],
      [
        ["Blessed Hands", "Quickened Spirit"],
        ["Raw Power", "Overflow Barrier"],
      ],
      [
        ["Relic Fury", "Sharpened Gear"],
        ["Armored Gear", "Relic Bulwark"],
      ],
      [
        ["Cling To Life", "Guardian Prayer"],
        ["Rapid Relief", "Divine Intervention"],
      ],
      [["Iron Ascent"], ["Vital Ascent"]],
    ]);
    for (const classId of CLASS_IDS) {
      for (const layer of pantheonTree(heroWith(5, classId))) {
        const { left, right } = layerSides(layer);
        const numbers = [...left, ...right].map(({ id }) =>
          Number(id.split("_node")[1]?.charAt(0))
        );
        expect(numbers).toEqual(layer.index === 6 ? [1, 2] : [3, 1, 2, 4]);
      }
    }
  });

  test("every node has a name and an effect without markup", () => {
    for (const classId of CLASS_IDS) {
      for (const { nodes } of pantheonTree(heroWith(5, classId))) {
        for (const { ability, boosts, icon, name } of nodes) {
          expect(name).not.toBe("");
          expect(ability !== "" || boosts.length > 0).toBe(true);
          expect(icon !== null || boosts.length > 0).toBe(true);
          expect(ability).not.toMatch(/[<>{}]/u);
        }
      }
    }
  });
});
