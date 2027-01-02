import { expect, test } from "bun:test";

import { renderTemplate, unknownPlaceholders } from "./alert-template";

const VALUES = { city: "Capital", names: null, world: "un1" };

test("fills in what it knows and shows the rest as written", () => {
  expect(renderTemplate("{city} on {world}: {typo}", VALUES)).toBe(
    "Capital on un1: {typo}"
  );
});

test("leaves out lines about nothing, but keeps the player's own", () => {
  expect(renderTemplate("{names}\n{city}\nHurry!", VALUES)).toBe(
    "Capital\nHurry!"
  );
  expect(renderTemplate("{names} in {city}", VALUES)).toBe(" in Capital");
});

test("finds placeholders that don't exist, once each", () => {
  expect(
    unknownPlaceholders("{city} {nme} {nme} {CITY}", Object.keys(VALUES))
  ).toEqual(["nme"]);
});
