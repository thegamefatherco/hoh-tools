import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { SAMPLE_REPLAY } from "../../tests/sample-replay.ts";
import {
  findReplay,
  readReplay,
  UnknownReplayFormatError,
} from "./battle-replay.ts";
import { WrappedResponse } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import {
  BattleReplayDTO,
  BattleReplayRequest,
} from "./generated/ts/hero_battle_replay.ts";

const BYTES = BattleReplayDTO.toBinary(SAMPLE_REPLAY);
const answer = base64encode(
  WrappedResponse.toBinary(
    WrappedResponse.create({
      response: Any.pack(SAMPLE_REPLAY, BattleReplayDTO),
    })
  )
);
const request = base64encode(
  BattleReplayRequest.toBinary(
    BattleReplayRequest.create({ battle_id: { bytes: new Uint8Array([7]) } })
  )
);

describe("findReplay", () => {
  test("takes the recording out of its answer as it is", () => {
    const found = findReplay(answer, {
      pathname: "/game/battle/replay",
      request,
    });
    expect(found?.battleId).toBe("07");
    expect(found?.replay).toEqual(BYTES);
  });

  test("ignores other calls", () => {
    expect(
      findReplay(answer, { pathname: "/game/battle/hero/start", request })
    ).toBeNull();
    expect(findReplay("%%%", { pathname: "/game/battle/replay" })).toBeNull();
  });
});

describe("readReplay", () => {
  const replay = readReplay(BYTES);

  test("knows who fights, with their health", () => {
    expect(replay.attacker).toEqual({ id: "8", name: "Ann", power: 5000 });
    expect(replay.defender?.alliance).toBe("Reds");
    expect(replay.units).toEqual([
      {
        id: 1,
        isHero: true,
        isOwn: true,
        maxHealth: 1000,
        slot: 1,
        unitId: "Hatshepsut",
        wave: 0,
      },
      {
        id: 2,
        isHero: false,
        isOwn: true,
        maxHealth: 200,
        slot: 1,
        unitId: "IberianEra_Player_Jinete",
        wave: 0,
      },
      {
        id: 11,
        isHero: true,
        isOwn: false,
        maxHealth: 800,
        slot: 5,
        unitId: "Odysseus",
        wave: 0,
      },
    ]);
  });

  test("lists what happened, and the abilities behind it", () => {
    const [wave] = replay.waves;
    expect(wave?.duration).toBe(4000);
    expect(wave?.events.map(({ kind }) => kind)).toEqual([
      "attack",
      "attack",
      "attack",
      "attack",
      "death",
      "ability",
      "control",
      "health",
      "control-end",
      "health",
      "death",
      "end",
    ]);
    // The second one comes from an effect of the ability.
    expect(
      wave?.events.flatMap((event) =>
        event.kind === "health" ? [[event.ability, event.change]] : []
      )
    ).toEqual([
      ["Hatshepsut_12", 50],
      ["Hatshepsut_12", -700],
    ]);
  });

  test("keeps where everybody was", () => {
    expect(replay.waves[0]?.frames[1]).toEqual({
      at: 2000,
      places: [
        [1, 4, 5],
        [11, 10, 7],
      ],
    });
  });

  test("refuses a format it doesn't know", () => {
    const newer = BattleReplayDTO.toBinary({
      ...SAMPLE_REPLAY,
      format_version: 2,
    });
    expect(() => readReplay(newer)).toThrow(UnknownReplayFormatError);
  });
});
