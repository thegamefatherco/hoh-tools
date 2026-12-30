import { describe, expect, test } from "bun:test";

import {
  automaticColumns,
  hasAddedColumn,
  ONLY_WHEN_CHOSEN,
  parseColumnChoices,
  reachedWidth,
  updateChoices,
} from "./column-choices";

const COLUMNS = [
  { enableHiding: false, id: "item" },
  { id: "level" },
  { id: "main", meta: { showFrom: 896 } },
  { id: "rarity", meta: { showFrom: ONLY_WHEN_CHOSEN } },
];
const NARROW = automaticColumns(COLUMNS, 400);
const WIDE = automaticColumns(COLUMNS, 896);

describe("automaticColumns", () => {
  test("shows a column from its width on, and never one that is only for choosing", () => {
    expect(automaticColumns(COLUMNS, 895).main).toBe(false);
    expect(WIDE).toEqual({
      item: true,
      level: true,
      main: true,
      rarity: false,
    });
  });
});

describe("reachedWidth", () => {
  test("only changes where a column appears", () => {
    expect(reachedWidth(COLUMNS, 895)).toBe(0);
    expect(reachedWidth(COLUMNS, 5000)).toBe(896);
  });
});

describe("updateChoices", () => {
  test("keeps only the column that changed", () => {
    expect(updateChoices({}, NARROW, { ...NARROW, main: true })).toEqual({
      main: true,
    });
    expect(updateChoices({}, WIDE, { ...WIDE, level: false })).toEqual({
      level: false,
    });
  });

  test("a column put back follows the width again", () => {
    expect(updateChoices({ main: true }, NARROW, NARROW)).toEqual({});
    expect(updateChoices({ level: false }, WIDE, WIDE)).toEqual({});
  });

  test("keeps a choice the width agrees with while another column changes", () => {
    const next = { ...WIDE, rarity: true };
    expect(updateChoices({ main: true }, WIDE, next)).toEqual({
      main: true,
      rarity: true,
    });
  });
});

describe("hasAddedColumn", () => {
  test("only when the width would leave the column out", () => {
    expect(hasAddedColumn({ main: true }, NARROW)).toBe(true);
    expect(hasAddedColumn({ main: true }, WIDE)).toBe(false);
    expect(hasAddedColumn({ level: false }, NARROW)).toBe(false);
  });
});

describe("parseColumnChoices", () => {
  test("drops unknown and fixed columns, and values that aren't choices", () => {
    expect(
      parseColumnChoices(
        { gone: true, item: false, level: "no", main: true },
        COLUMNS
      )
    ).toEqual({ main: true });
  });

  test("starts fresh from a damaged entry", () => {
    for (const value of [null, undefined, "x", 3, []]) {
      expect(parseColumnChoices(value, COLUMNS)).toEqual({});
    }
  });
});
