import { expect, test } from "bun:test";

import { OPENINGS } from "@hoh-tools/negotiation/openings";
import { solve } from "@hoh-tools/negotiation/solver";
import type { SolveOk } from "@hoh-tools/negotiation/solver";

import { moveNote } from "./move-note";

const opening = (): SolveOk => {
  const result = solve({ T: 3, history: [], k: 5, n: 6, openings: OPENINGS });
  if (result.status !== "ok") {
    throw new Error("The opening has a recommendation");
  }
  return result;
};

test("the opening note names the best pattern and the runner-up", () => {
  const note = moveNote(opening());
  expect(note).toStartWith("Opening: ");
  expect(note).toContain("Next best: ");
});

test("a search cut short says so, and other moves have no note", () => {
  const later: SolveOk = {
    ...opening(),
    alternatives: null,
    method: "search",
  };
  expect(moveNote({ ...later, timedOut: true })).toContain("time limit");
  expect(moveNote(later)).toBeNull();
});
