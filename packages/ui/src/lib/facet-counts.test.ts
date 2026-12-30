import { describe, expect, test } from "bun:test";

import type { DataTableColumnMeta } from "./data-table-types";
import { facetCounts, withPresentOptions } from "./facet-counts";

const ROWS = [
  { colour: "red", tags: ["a", "b"] },
  { colour: "red", tags: ["b", "b"] },
  { colour: "blue", tags: [] },
];
const FACETS = facetCounts(ROWS, {
  colour: ({ colour }: (typeof ROWS)[number]) => colour,
  tags: ({ tags }: (typeof ROWS)[number]) => tags,
});

describe("facetCounts", () => {
  test("counts rows per value, a row once per value it has", () => {
    expect(FACETS).toEqual({
      colour: { blue: 1, red: 2 },
      tags: { a: 1, b: 2 },
    });
  });
});

describe("withPresentOptions", () => {
  test("keeps only the options some row has, and leaves other columns alone", () => {
    const options = ["red", "green", "blue"].map((value) => ({
      label: value,
      value,
    }));
    const plain = { id: "name", meta: { label: "Name" } };
    const [colour, name] = withPresentOptions<{
      id: string;
      meta?: DataTableColumnMeta;
    }>([{ id: "colour", meta: { options } }, plain], FACETS);
    expect(colour?.meta?.options?.map(({ value }) => value)).toEqual([
      "red",
      "blue",
    ]);
    expect(name).toBe(plain);
  });
});
