import { describe, expect, test } from "bun:test";

import { buildingById, buildingsForCity } from "../src/data.ts";
import type { RawBuilding } from "../src/data.ts";
import { isEmptyQuery, matchesQuery, parseQuery } from "../src/query.ts";
import type { QueryContext } from "../src/query.ts";

const building = (id: string): RawBuilding => {
  const found = buildingById(id);
  if (found === undefined) {
    throw new Error(`Missing building ${id}`);
  }
  return found;
};

const SIEGE = building("ByzantineEra_Barracks_Siege_2");
const DOMESTIC_FARM = building("KingdomOfSicily_Farm_Domestic_1");
const PREMIUM_FARM = building("RomanEmpire_Farm_Premium_1");
const HOME = building("LateGothicEra_Home_Average_3");

const matches = (
  text: string,
  target: RawBuilding,
  context?: QueryContext
): boolean => matchesQuery(parseQuery(text), target, context);

describe("parseQuery", () => {
  test("empty text filters nothing", () => {
    expect(isEmptyQuery(parseQuery("   "))).toBe(true);
  });

  test("reads clauses with and without a colon", () => {
    const query = parseQuery("level:>12 level<30 type:farm,home");
    expect(query.errors).toEqual([]);
    expect(query.clauses).toEqual([
      { key: "level", negate: false, op: ">", values: ["12"] },
      { key: "level", negate: false, op: "<", values: ["30"] },
      { key: "type", negate: false, op: "=", values: ["farm", "home"] },
    ]);
  });

  test("keeps plain words and negated words", () => {
    const query = parseQuery("premium -farm");
    expect(query.words).toEqual([
      { negate: false, text: "premium" },
      { negate: true, text: "farm" },
    ]);
  });

  test("reports unknown keys and bad values", () => {
    const query = parseQuery("colour:red level:abc size:big is:shiny type:>3");
    expect(query.clauses).toEqual([]);
    expect(query.errors).toHaveLength(5);
  });

  test("an unknown key with an operator but no colon is a word", () => {
    expect(parseQuery("a<b").words).toEqual([{ negate: false, text: "a<b" }]);
  });
});

describe("matchesQuery", () => {
  test("level comparisons", () => {
    expect(matches("level:18", SIEGE)).toBe(true);
    expect(matches("lv:18", SIEGE)).toBe(true);
    expect(matches("level:<18", SIEGE)).toBe(false);
    expect(matches("level:<=18", SIEGE)).toBe(true);
    expect(matches("level:>17 level<19", SIEGE)).toBe(true);
    expect(matches("level:>=19", SIEGE)).toBe(false);
  });

  test("types by type, family, family word and alias", () => {
    expect(matches("type:barracks", SIEGE)).toBe(true);
    expect(matches("type:siege", SIEGE)).toBe(true);
    expect(matches("type:siegeBarracks", SIEGE)).toBe(true);
    expect(matches("type:military", SIEGE)).toBe(true);
    expect(matches("type:house", HOME)).toBe(true);
    expect(matches("type:homes", HOME)).toBe(true);
    expect(matches("type:farm", HOME)).toBe(false);
    expect(matches("type:premium", PREMIUM_FARM)).toBe(true);
    expect(matches("type:premium", DOMESTIC_FARM)).toBe(false);
  });

  test("comma values are OR'd and negation inverts a clause", () => {
    expect(matches("type:farm,home", HOME)).toBe(true);
    expect(matches("type:farm,home", SIEGE)).toBe(false);
    expect(matches("-type:home", HOME)).toBe(false);
    expect(matches("-type:home", SIEGE)).toBe(true);
  });

  test("ages by prefix, contained word and order", () => {
    expect(matches("era:byz", SIEGE)).toBe(true);
    expect(matches("age:gothic", HOME)).toBe(true);
    expect(matches("age:lategothic", HOME)).toBe(true);
    expect(matches("age:>=byzantine", HOME)).toBe(true);
    expect(matches("age:<byzantine", HOME)).toBe(false);
    expect(matches("-era:byz", SIEGE)).toBe(false);
  });

  test("size in either orientation", () => {
    expect(matches("size:4x4", DOMESTIC_FARM)).toBe(true);
    expect(matches(`size:${SIEGE.h}x${SIEGE.w}`, SIEGE)).toBe(true);
    expect(matches("size:1x9", SIEGE)).toBe(false);
  });

  test("is: flags", () => {
    expect(matches("is:pinned", HOME, { pinned: 2 })).toBe(true);
    expect(matches("is:pinned", HOME)).toBe(false);
    expect(matches("-is:pinned", HOME)).toBe(true);
    const water = [
      ...buildingsForCity("Arabia_Petra"),
      ...buildingsForCity("China"),
    ].find((entry) => entry.wa === 1);
    if (water !== undefined) {
      expect(matches("is:water", water)).toBe(true);
    }
    expect(matches("is:water", HOME)).toBe(false);
  });

  test("words match the display name or id", () => {
    expect(matches("average home", HOME)).toBe(true);
    expect(matches("lv 42", HOME)).toBe(true);
    expect(matches("-average", HOME)).toBe(false);
  });

  test("combined filters over a city", () => {
    const query = parseQuery("type:farm level:>=12 -type:premium");
    const found = buildingsForCity("Capital").filter((entry) =>
      matchesQuery(query, entry)
    );
    expect(found.length).toBeGreaterThan(0);
    for (const entry of found) {
      expect(entry.t).toBe("farm");
      expect(entry.lv ?? 0).toBeGreaterThanOrEqual(12);
      expect(entry.g?.startsWith("premium")).toBe(false);
    }
  });
});
