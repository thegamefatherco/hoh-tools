import { expect, test } from "bun:test";

import { definitionsOf } from "./alert-definitions";

test("lists resources that are alike together, without what nobody waits for", () => {
  const sections = Map.groupBy(
    definitionsOf("resources"),
    ({ section }) => section
  );
  expect(
    [...sections].map(([section, definitions]) => [
      section,
      definitions.map(({ label }) => label),
    ])
  ).toEqual([
    ["Resources", ["Coins", "Food", "Research Points"]],
    ["PvP", ["Arena Tokens", "Elite Arena Tokens"]],
    ["Stamina", ["Atlantis Energy", "Stamina"]],
    ["Treasure Hunt", ["Compasses"]],
    ["Historic Battles", ["Time Keys"]],
    ["Events", ["Duat Keys", "Siren Shells", "Steps"]],
    ["Allied Cultures", ["Camels"]],
    [
      "Special Buildings",
      ["Minoan Watchtower pieces", "Scholars Lyceum pieces", "School pieces"],
    ],
  ]);
});
