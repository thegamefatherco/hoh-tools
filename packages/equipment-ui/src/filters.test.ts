import { describe, expect, test } from "bun:test";

import { className, colorName, heroById } from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { ItemReview } from "@hoh-tools/equipment/review";

import {
  matchesHero,
  matchesItem,
  matchesLevelling,
  matchesSell,
  NO_HERO_FILTERS,
  NO_ITEM_FILTERS,
  NO_LEVELLING_FILTERS,
  NO_SELL_FILTERS,
  toggle,
} from "./filters.ts";

const item = (patch: Partial<OwnedItem>): OwnedItem => ({
  heroId: null,
  id: "1",
  level: 1,
  main: "Attack",
  rarity: 3,
  set: "Maori",
  slot: "Hat",
  subs: [],
  ...patch,
});

const review = (
  patch: Partial<OwnedItem>,
  verdict: ItemReview["verdict"] = "keeper"
): ItemReview => ({
  bestHeroId: null,
  fit: 0,
  item: item(patch),
  reasons: [],
  sellEmbers: 0,
  thumbsUp: false,
  verdict,
  worthLevelling: null,
});

describe("toggle", () => {
  test("adds a missing value and removes a present one", () => {
    expect(toggle(["Hat"], "Ring")).toEqual(["Hat", "Ring"]);
    expect(toggle(["Hat", "Ring"], "Hat")).toEqual(["Ring"]);
  });
});

describe("matchesHero", () => {
  const tell = heroById("WilliamTell");

  test("no filters match every hero", () => {
    expect(matchesHero("WilliamTell", NO_HERO_FILTERS)).toBe(true);
  });

  test("search is case-insensitive and ignores surrounding spaces", () => {
    expect(
      matchesHero("WilliamTell", { ...NO_HERO_FILTERS, query: "  tELL " })
    ).toBe(true);
    expect(
      matchesHero("WilliamTell", { ...NO_HERO_FILTERS, query: "lincoln" })
    ).toBe(false);
  });

  test("search also matches the hero's class and colour words", () => {
    const query = `${colorName(tell?.color ?? "")} ${className(tell?.class ?? "")} tell`;
    expect(matchesHero("WilliamTell", { ...NO_HERO_FILTERS, query })).toBe(
      true
    );
    expect(
      matchesHero("WilliamTell", { ...NO_HERO_FILTERS, query: "tell lincoln" })
    ).toBe(false);
  });

  test("class and colour filters accept any of the selected values", () => {
    expect(tell).toBeDefined();
    const classId = tell?.class ?? "";
    const color = tell?.color ?? "";
    expect(
      matchesHero("WilliamTell", {
        ...NO_HERO_FILTERS,
        classes: ["Healer", classId],
      })
    ).toBe(true);
    expect(
      matchesHero("WilliamTell", {
        ...NO_HERO_FILTERS,
        colors: [color, "purple"],
      })
    ).toBe(true);
    expect(
      matchesHero("WilliamTell", {
        ...NO_HERO_FILTERS,
        colors: ["red", "green", "blue", "purple", "yellow"].filter(
          (entry) => entry !== color
        ),
      })
    ).toBe(false);
  });
});

describe("matchesItem", () => {
  test("no filters match every item", () => {
    expect(matchesItem(review({}), NO_ITEM_FILTERS)).toBe(true);
  });

  test("slots, rarities and sets accept any of the selected values", () => {
    const filters = {
      ...NO_ITEM_FILTERS,
      rarities: [3, 5],
      sets: ["Maori", "Bedouin"],
      slots: ["Hat", "Ring"],
    };
    expect(matchesItem(review({}), filters)).toBe(true);
    expect(matchesItem(review({ slot: "Neck" }), filters)).toBe(false);
    expect(matchesItem(review({ rarity: 4 }), filters)).toBe(false);
    expect(matchesItem(review({ set: "Jester" }), filters)).toBe(false);
  });

  test("ownership and verdict", () => {
    const worn = review({ heroId: "WilliamTell" }, "sell");
    expect(
      matchesItem(worn, { ...NO_ITEM_FILTERS, ownership: "equipped" })
    ).toBe(true);
    expect(matchesItem(worn, { ...NO_ITEM_FILTERS, ownership: "free" })).toBe(
      false
    );
    expect(matchesItem(worn, { ...NO_ITEM_FILTERS, verdict: "sell" })).toBe(
      true
    );
    expect(matchesItem(worn, { ...NO_ITEM_FILTERS, verdict: "keeper" })).toBe(
      false
    );
  });
});

describe("matchesSell", () => {
  test("filters by level next to the slot, rarity and set", () => {
    const first = review({ level: 1 }, "sell");
    const levelled = review({ level: 5 }, "sell");
    expect(matchesSell(first, NO_SELL_FILTERS)).toBe(true);
    expect(matchesSell(first, { ...NO_SELL_FILTERS, level: "first" })).toBe(
      true
    );
    expect(matchesSell(levelled, { ...NO_SELL_FILTERS, level: "first" })).toBe(
      false
    );
    expect(
      matchesSell(levelled, { ...NO_SELL_FILTERS, level: "levelled" })
    ).toBe(true);
    expect(matchesSell(first, { ...NO_SELL_FILTERS, slots: ["Ring"] })).toBe(
      false
    );
  });
});

describe("matchesLevelling", () => {
  test("filters by the hero to level for, not the one wearing the item", () => {
    const entry: ItemReview = {
      ...review({ heroId: "Leonidas" }),
      worthLevelling: {
        currentFit: 0.1,
        heroId: "WilliamTell",
        potentialFit: 0.5,
      },
    };
    const forHero = (heroId: string): boolean =>
      matchesLevelling(entry, { ...NO_LEVELLING_FILTERS, heroId });
    expect(matchesLevelling(entry, NO_LEVELLING_FILTERS)).toBe(true);
    expect(forHero("WilliamTell")).toBe(true);
    expect(forHero("Leonidas")).toBe(false);
    expect(
      matchesLevelling(entry, { ...NO_LEVELLING_FILTERS, ownership: "free" })
    ).toBe(false);
  });
});
