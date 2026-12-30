import { describe, expect, test } from "bun:test";

import {
  activeLabelRow,
  gridEntries,
  mergeIndexes,
  optionRowsOf,
  rowCountOf,
  tableLines,
} from "./virtual-rows";
import type { GridEntry, VirtualRow } from "./virtual-rows";

const GAP = 8;
const HEIGHT = 100;

const row = (index: number, gap = GAP): VirtualRow => {
  const start = index * (HEIGHT + gap);
  return { end: start + HEIGHT, index, start };
};

const totalOf = (rows: number, gap = GAP): number =>
  rows * HEIGHT + (rows - 1) * gap;

/** The height the entries take up in a CSS grid with this many columns. */
const renderedHeight = (
  entries: readonly GridEntry[],
  columns: number,
  gap: number
): number => {
  const spacers = entries.filter((entry) => entry.kind === "spacer");
  const items = entries.length - spacers.length;
  const rows = rowCountOf(items, columns);
  return (
    spacers.reduce((sum, spacer) => sum + spacer.height, 0) +
    rows * HEIGHT +
    (rows + spacers.length - 1) * gap
  );
};

describe("gridEntries", () => {
  test("keeps the full height whichever rows are rendered", () => {
    const shape = { columns: 3, count: 29, gap: GAP, total: totalOf(10) };
    for (const indexes of [
      [0, 1],
      [4, 5, 6],
      [1, 5, 6],
      [8, 9],
      [0, 9],
    ]) {
      const entries = gridEntries(
        indexes.map((index) => row(index)),
        shape
      );
      expect(renderedHeight(entries, shape.columns, GAP)).toBe(shape.total);
    }
  });

  test("adds no spacer when every row is rendered", () => {
    const entries = gridEntries([row(0), row(1)], {
      columns: 2,
      count: 3,
      gap: GAP,
      total: totalOf(2),
    });
    expect(entries).toEqual([
      { index: 0, kind: "item" },
      { index: 1, kind: "item" },
      { index: 2, kind: "item" },
    ]);
  });

  test("works without a gap", () => {
    const entries = gridEntries([row(2, 0)], {
      columns: 1,
      count: 5,
      gap: 0,
      total: totalOf(5, 0),
    });
    expect(entries).toEqual([
      { height: 200, key: "before-2", kind: "spacer" },
      { index: 2, kind: "item" },
      { height: 200, key: "after", kind: "spacer" },
    ]);
  });
});

test("mergeIndexes adds the kept rows in order and drops stale ones", () => {
  expect(mergeIndexes([4, 5, 6], [1, 5, 9, -1], 9)).toEqual([1, 4, 5, 6]);
});

describe("optionRowsOf", () => {
  test("numbers options across groups, without counting the labels", () => {
    const { labelRows, optionRows, rows } = optionRowsOf<string>([
      { items: ["a", "b"], value: "First" },
      { items: ["c"], value: "Second" },
    ]);
    expect(labelRows).toEqual([0, 3]);
    expect(optionRows).toEqual([1, 2, 4]);
    expect(rows[4]).toEqual({ index: 2, item: "c", kind: "option" });
  });

  test("accepts a flat list and unnamed groups", () => {
    expect(optionRowsOf<string>(["a", "b"]).optionRows).toEqual([0, 1]);
    expect(
      optionRowsOf<string>([{ items: ["a"], value: "" }]).labelRows
    ).toEqual([]);
  });
});

test("activeLabelRow is the last label at or above the top row", () => {
  expect(activeLabelRow([0, 3, 9], 0)).toBe(0);
  expect(activeLabelRow([0, 3, 9], 8)).toBe(3);
  expect(activeLabelRow([2], 1)).toBeNull();
});

describe("tableLines", () => {
  test("an expanded row is followed by its details, with a key of their own", () => {
    expect(tableLines(["a", "b", "c"], new Set(["b", "gone"]))).toEqual([
      { key: "a", kind: "row", row: 0 },
      { key: "b", kind: "row", row: 1 },
      { key: "b:detail", kind: "detail", row: 1 },
      { key: "c", kind: "row", row: 2 },
    ]);
  });
});
