import { expect, test } from "bun:test";

import { createTimeline } from "@hoh-tools/battle-log/timeline";
import { readReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import { BattleReplayDTO } from "@hoh-tools/gamedata/proto/generated/hero_battle_replay";

import { SAMPLE_REPLAY } from "../../gamedata/tests/sample-replay.ts";
import { momentsOf } from "./replay-events.ts";

test("tells what happened in order", () => {
  const replay = readReplay(BattleReplayDTO.toBinary(SAMPLE_REPLAY));
  expect(
    momentsOf(createTimeline(replay)).map(({ at, text }) => [at, text])
  ).toEqual([
    [1000, "Hatshepsut loses the last Jinete"],
    [2000, "Hatshepsut uses Thebes' Tranquility"],
    [2000, "Odysseus is stunned"],
    [3500, "Odysseus falls"],
  ]);
});

test("leaves out soldiers while others of their squad stand", () => {
  const replay = readReplay(BattleReplayDTO.toBinary(SAMPLE_REPLAY));
  const [, soldier] = replay.units;
  if (soldier === undefined) {
    throw new Error("The sample has no soldier");
  }
  const timeline = createTimeline({
    ...replay,
    units: [...replay.units, { ...soldier, id: 3 }],
  });
  expect(momentsOf(timeline).map(({ at, side }) => [at, side])).toEqual([
    [2000, "own"],
    [2000, "enemy"],
    [3500, "enemy"],
  ]);
});
