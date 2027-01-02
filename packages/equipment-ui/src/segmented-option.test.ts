import { expect, test } from "bun:test";

import { pressedOption } from "./segmented-option.ts";

const LANES = [
  { id: 0, label: "Lane 1" },
  { id: 1, label: "Lane 2" },
];

test("gives numbers back as numbers", () => {
  expect(pressedOption(LANES, ["1"])?.id).toBe(1);
  expect(pressedOption(LANES, ["0"])?.id).toBe(0);
});

test("ignores pressing the active option again", () => {
  expect(pressedOption(LANES, [])).toBeUndefined();
});
