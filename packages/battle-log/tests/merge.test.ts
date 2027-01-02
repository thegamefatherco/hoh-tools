import { describe, expect, test } from "bun:test";

import { readReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import type { PastBattle } from "@hoh-tools/gamedata/proto/battle-types";

import { groupBattles, logStats } from "../src/log-stats.ts";
import { applyPastBattle, applyReplay, withPlayers } from "../src/merge.ts";
import { modeOf, placeLabel } from "../src/modes.ts";
import {
  contextAt,
  recordOf,
  recordsOf,
  REPLAY_BYTES,
  START,
} from "./fixture.ts";

const PLAYERS = withPlayers(
  { allies: [], names: {}, ownId: null },
  {
    alliances: [
      ["9", "10"],
      ["7", "8"],
    ],
    names: { 7: "Ann", 8: "Bob", 9: "Eve" },
    ownId: "7",
  }
);
const past = (change: Partial<PastBattle> = {}): PastBattle => ({
  at: START,
  attacker: { id: "7", name: "" },
  battleId: "aa",
  defender: { id: "9", name: "" },
  enemies: [],
  location: { poi: 3, type: "WoABattleLocationDTO" },
  own: [],
  result: "won",
  ...change,
});

describe("battles the player fights", () => {
  test("are told from start to end", () => {
    const { details, summary } = recordOf("arena-resolve");
    expect(summary).toMatchObject({
      at: START,
      detail: "recap",
      mode: "arena",
      opponent: { name: "Opponent 1" },
      result: "lost",
      side: "attack",
      style: "resolved",
    });
    expect(summary.ownHeroes).toHaveLength(5);
    expect(summary.ownHeroes[0]).toBe("Hatshepsut");
    expect(details.waves).toHaveLength(1);
  });

  test("know whether they were played or resolved, also halfway", () => {
    expect(recordOf("campaign-no-resolve").summary.style).toBe("played");
    expect(recordOf("th-no-resolve").summary.style).toBe("played");
    expect(recordOf("th-resolve").summary.style).toBe("resolved");
    expect(recordOf("th-resolve-after-start").summary.style).toBe("resolved");
    expect(recordOf("elite-arena-resolve-after-start").summary.style).toBe(
      "resolved"
    );
  });

  test("keep every wave with its own enemies", () => {
    const { details, summary } = recordOf("th-no-resolve");
    expect(details.waves.map(({ enemies }) => enemies.length)).toEqual([6, 6]);
    expect(details.waves.every(({ left }) => left !== null)).toBe(true);
    expect(details.inputs).toHaveLength(8);
    expect(placeLabel(summary.location)).toBe("Grandmaster I · Stage 1 · 20");
    expect(summary.duration).toBeCloseTo(17.43, 2);
  });

  test("are known without their start, which can be missed", () => {
    const { details, summary } = recordOf("elite-arena-no-resolve");
    expect(summary).toMatchObject({ detail: "recap", result: "lost" });
    expect(summary.style).toBeUndefined();
    expect(details.own).toEqual([]);
  });
});

test("the stages of a match make one group", () => {
  const stages = recordsOf("elite-arena-resolve").map(({ summary }) => summary);
  const arena = recordOf("arena-resolve").summary;
  const groups = groupBattles([arena, ...stages.toReversed()]);
  expect(groups.map(({ battles }) => battles.length).toSorted()).toEqual([
    1, 3,
  ]);
  const match = groups.find(({ battles }) => battles.length === 3);
  expect(match?.battles.map(({ result }) => result)).toEqual([
    "lost",
    "won",
    "won",
  ]);
  const stats = logStats([arena, ...stages]);
  expect(stats.total).toMatchObject({ battles: 4, wins: 2 });
  expect(stats.byMode[0]).toMatchObject({ battles: 3, key: "elite-arena" });
});

describe("battles from the game's logs", () => {
  test("take the player's side, with names", () => {
    const own = applyPastBattle(undefined, past(), contextAt(0, PLAYERS));
    expect(own.summary).toMatchObject({
      detail: "none",
      mode: "atlantis",
      opponent: { id: "9", name: "Eve" },
      side: "attack",
    });
    expect(own.summary.ally).toBeUndefined();

    const allied = applyPastBattle(
      undefined,
      past({
        attacker: { id: "9", name: "" },
        defender: { id: "8", name: "" },
      }),
      contextAt(0, PLAYERS)
    );
    expect(allied.summary).toMatchObject({
      ally: { name: "Bob" },
      opponent: { name: "Eve" },
      side: "defense",
    });
    expect(logStats([allied.summary]).total.battles).toBe(0);
  });

  test("don't take a side nobody knows", () => {
    const { summary } = applyPastBattle(undefined, past(), contextAt(0));
    expect(summary.side).toBeNull();
    expect(summary.opponent?.id).toBe("9");
  });

  test("only add to what was seen during a battle", () => {
    const fought = recordOf("arena-resolve");
    const merged = applyPastBattle(
      fought,
      past({ battleId: fought.summary.id, points: -12 }),
      contextAt(START + 1, PLAYERS)
    );
    expect(merged.summary).toEqual({ ...fought.summary, points: -12 });
    expect(merged.details).toBe(fought.details);
  });
});

describe("recordings", () => {
  const replay = readReplay(REPLAY_BYTES);

  test("bring the heroes, and turn around for a defense", () => {
    const listed = applyPastBattle(
      undefined,
      past({
        attacker: { id: "9", name: "" },
        defender: { id: "7", name: "" },
        result: null,
      }),
      contextAt(0, PLAYERS)
    );
    const { details, summary } = applyReplay(
      listed,
      "aa",
      REPLAY_BYTES,
      replay,
      contextAt(1, PLAYERS)
    );
    expect(summary).toMatchObject({
      detail: "replay",
      duration: 4,
      enemyHeroes: ["Hatshepsut"],
      ownHeroes: ["Odysseus"],
      result: "lost",
      side: "defense",
    });
    expect(details.replay).toBe(REPLAY_BYTES);
  });

  test("are kept even when this version can't read them", () => {
    const { summary } = applyReplay(
      undefined,
      "bb",
      REPLAY_BYTES,
      null,
      contextAt(1)
    );
    expect(summary).toMatchObject({ detail: "replay", mode: "other" });
  });
});

test("tells modes apart", () => {
  expect(modeOf({ pvp: "EliteArena", type: "x" })).toBe("elite-arena");
  expect(
    modeOf({ encounter: "FallOfTroy_1", type: "HistoricBattleLocationDTO" })
  ).toBe("historic");
  expect(modeOf({ encounter: "TeslaStormRed_1", type: "x" })).toBe(
    "tesla-storm"
  );
  expect(modeOf({ type: "SomethingNewDTO" })).toBe("other");
});
