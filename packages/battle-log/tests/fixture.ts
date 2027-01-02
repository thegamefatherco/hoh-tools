import { readBattleEvents } from "@hoh-tools/gamedata/proto/battle-events";
/** The recorded calls of gamedata's tests, as the extension would hand them on. */
import { BattleReplayDTO } from "@hoh-tools/gamedata/proto/generated/hero_battle_replay";

import calls from "../../gamedata/tests/fixtures/battle-calls.json" with { type: "json" };
import { SAMPLE_REPLAY } from "../../gamedata/tests/sample-replay.ts";
import { applyBattleEvent, NO_PLAYERS } from "../src/merge.ts";
import type { MergeContext } from "../src/merge.ts";
import type { BattleRecord } from "../src/record.ts";

export type Recording = keyof typeof calls;

export const START = Date.parse("2027-01-02T10:00:00Z");

export const contextAt = (now: number, players = NO_PLAYERS): MergeContext => ({
  now,
  players,
  server: "un1",
});

/** The battles of a recording, in order. */
export const recordsOf = (name: Recording): BattleRecord[] => {
  const records = new Map<string, BattleRecord>();
  for (const { at, pathname, request, response } of calls[name] as {
    at: number;
    pathname: string;
    request?: string;
    response?: string;
  }[]) {
    if (response === undefined) {
      continue;
    }
    for (const event of readBattleEvents(response, {
      pathname,
      ...(request !== undefined && { request }),
    })) {
      if (event.kind !== "past") {
        records.set(
          event.battleId,
          applyBattleEvent(
            records.get(event.battleId),
            event,
            contextAt(START + at)
          )
        );
      }
    }
  }
  return [...records.values()];
};

export const recordOf = (name: Recording): BattleRecord => {
  const [record] = recordsOf(name);
  if (record === undefined) {
    throw new Error(`${name} has no battle`);
  }
  return record;
};

export const REPLAY_BYTES = BattleReplayDTO.toBinary(SAMPLE_REPLAY);
