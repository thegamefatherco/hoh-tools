import { describe, expect, test } from "bun:test";

import { matchesWords } from "./search-combobox";

describe("matchesWords", () => {
  const text = "stage 3 encounter 12 enc 12 3-12";

  test("an empty query matches everything", () => {
    expect(matchesWords(text, "  ")).toBe(true);
  });

  test("each query word must start a word of the text", () => {
    expect(matchesWords(text, "stage 3")).toBe(true);
    expect(matchesWords(text, "3-1")).toBe(true);
    expect(matchesWords(text, "enc 12")).toBe(true);
    expect(matchesWords(text, "2")).toBe(false);
    expect(matchesWords(text, "stage 4")).toBe(false);
  });

  test("is case-insensitive and splits on middle dots", () => {
    expect(matchesWords("Arabia · Petra", "PETRA arab")).toBe(true);
  });
});
