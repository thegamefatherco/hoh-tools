import { expect, test } from "bun:test";

import type { SquadStats } from "@hoh-tools/battle-log/replay-stats";

import { matchupRows } from "./matchup-rows.ts";

const squad = (key: string, side: SquadStats["side"]): SquadStats => ({
  aliveFor: 0,
  attacks: 0,
  casts: 0,
  controlled: 0,
  crits: 0,
  dealt: 0,
  dodged: 0,
  firstCast: null,
  healed: 0,
  heroId: null,
  isAlive: true,
  key,
  name: key,
  side,
  sources: [],
  taken: 0,
  targets: 0,
});

test("matchups get their squads; those of unknown squads are left out", () => {
  const rows = matchupRows(
    [
      { from: "a", hits: 2, to: "b", total: 50 },
      { from: "a", hits: 1, to: "gone", total: 10 },
    ],
    [squad("a", "own"), squad("b", "enemy")]
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    attacker: { key: "a" },
    hits: 2,
    key: "a>b",
    target: { key: "b" },
    total: 50,
  });
});
