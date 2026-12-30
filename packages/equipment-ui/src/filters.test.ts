import { describe, expect, test } from "bun:test";

import { className, colorName, heroById } from "@hoh-tools/equipment/data";
import type { ItemReview } from "@hoh-tools/equipment/review";

import {
  filterLevelling,
  heroSearchText,
  NO_LEVELLING_FILTERS,
  toggle,
} from "./filters.ts";
import type { LevellingFilters } from "./filters.ts";
import { matchesSearch } from "./team-model.ts";

describe("toggle", () => {
  test("adds a missing value and removes a present one", () => {
    expect(toggle(["Hat"], "Ring")).toEqual(["Hat", "Ring"]);
    expect(toggle(["Hat", "Ring"], "Hat")).toEqual(["Ring"]);
  });
});

const finds = (query: string): boolean =>
  matchesSearch(heroSearchText("WilliamTell"), query);

describe("heroSearchText", () => {
  const tell = heroById("WilliamTell");
  test("search is case-insensitive and ignores surrounding spaces", () => {
    expect(finds("  tELL ")).toBe(true);
    expect(finds("lincoln")).toBe(false);
  });

  test("search also matches the hero's class and colour words", () => {
    expect(
      finds(
        `${colorName(tell?.color ?? "")} ${className(tell?.class ?? "")} tell`
      )
    ).toBe(true);
    expect(finds("tell lincoln")).toBe(false);
  });
});

describe("filterLevelling", () => {
  const entry: ItemReview = {
    bestHeroId: null,
    bestHeroPlan: null,
    betterOwned: 0,
    fit: 0,
    item: {
      heroId: null,
      id: "1",
      level: 1,
      main: "Attack",
      rarity: 3,
      set: "Maori",
      slot: "Hat",
      subs: [],
    },
    reasons: [],
    sellEmbers: 0,
    thumbsUp: false,
    value: 0,
    verdict: "keeper",
    worthLevelling: [
      {
        currentFit: 0.1,
        heroId: "WilliamTell",
        plan: "inUse",
        potentialFit: 0.5,
      },
      {
        currentFit: 0,
        heroId: "JaneAusten",
        plan: "later",
        potentialFit: 0.6,
      },
    ],
  };
  const heroesLeft = (patch: Partial<LevellingFilters>): string[] =>
    filterLevelling([entry], { ...NO_LEVELLING_FILTERS, ...patch }).flatMap(
      ({ worthLevelling }) => worthLevelling.map(({ heroId }) => heroId)
    );

  test("without filters, every hero's advice stays", () => {
    expect(heroesLeft({})).toEqual(["WilliamTell", "JaneAusten"]);
  });

  test("by hero and by plan, only the advice asked for is left", () => {
    expect(heroesLeft({ heroId: "JaneAusten" })).toEqual(["JaneAusten"]);
    expect(heroesLeft({ plan: "inUse" })).toEqual(["WilliamTell"]);
    expect(heroesLeft({ plan: "later" })).toEqual(["JaneAusten"]);
    expect(heroesLeft({ heroId: "WilliamTell", plan: "later" })).toEqual([]);
    expect(heroesLeft({ heroId: "Leonidas" })).toEqual([]);
  });
});
