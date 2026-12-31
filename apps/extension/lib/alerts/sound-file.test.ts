import { expect, test } from "bun:test";

import {
  durationProblem,
  hasRoomFor,
  MAX_BYTES,
  MAX_LIBRARY_LENGTH,
  MAX_SECONDS,
  sizeProblem,
} from "./sound-file";
import type { AlertSound } from "./sound-file";

const soundOf = (length: number): AlertSound => ({
  dataUrl: "a".repeat(length),
  name: "",
});

test("accepts files up to the limits", () => {
  expect(sizeProblem(MAX_BYTES)).toBeNull();
  expect(durationProblem(MAX_SECONDS)).toBeNull();
});

test("rejects files over the limits", () => {
  expect(sizeProblem(MAX_BYTES + 1)).toContain("1 MB");
  for (const seconds of [MAX_SECONDS + 0.1, Number.POSITIVE_INFINITY]) {
    expect(durationProblem(seconds)).toContain("30 seconds");
  }
});

test("rejects files without sound", () => {
  for (const seconds of [0, Number.NaN]) {
    expect(durationProblem(seconds)).toContain("can't play");
  }
});

test("leaves storage for the other features", () => {
  const stored = { bell: soundOf(MAX_LIBRARY_LENGTH - 1) };
  expect(hasRoomFor(stored, soundOf(1))).toBe(true);
  expect(hasRoomFor(stored, soundOf(2))).toBe(false);
});
