import { expect, test } from "bun:test";

import { hasAll, hasAny, matchesText } from "./column-filters.ts";

const rowOf = (value: unknown): { getValue: () => unknown } => ({
  getValue: () => value,
});
const subs = rowOf(["CritChance", "Defense"]);

test("hasAll needs every chosen value", () => {
  expect(hasAll(subs, "subs", ["CritChance"])).toBe(true);
  expect(hasAll(subs, "subs", ["CritChance", "Defense"])).toBe(true);
  expect(hasAll(subs, "subs", ["CritChance", "Attack"])).toBe(false);
});

test("hasAny needs one", () => {
  expect(hasAny(subs, "subs", ["CritChance", "Attack"])).toBe(true);
  expect(hasAny(subs, "subs", ["Attack"])).toBe(false);
});

test("matchesText needs every word, in any order", () => {
  const text = rowOf("Arena Eve Hatshepsut");
  expect(matchesText(text, "search", "hatshepsut EVE")).toBe(true);
  expect(matchesText(text, "search", "hatshepsut ann")).toBe(false);
});
