import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import calls from "../../tests/fixtures/battle-calls.json" with { type: "json" };
import { readBattleEvents, readPlayers } from "./battle-events.ts";
import type { BattleEvent } from "./battle-types.ts";
import { AllianceMembersResponse } from "./generated/ts/alliance.ts";
import { WrappedResponse } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import { PlayerDTO } from "./generated/ts/player.ts";
import {
  PvpBattleHistoryRequest,
  PvpBattleHistoryResponse,
} from "./generated/ts/pvp.ts";
import {
  WoABattleLogResponse,
  WoABattleLogTypeDTO,
} from "./generated/ts/woa.ts";

/** Calls recorded in the game, without what names a player. */
type Recording = keyof typeof calls;
type Of<K extends BattleEvent["kind"]> = Extract<BattleEvent, { kind: K }>;

const eventsOf = (name: Recording): BattleEvent[] =>
  (
    calls[name] as { pathname: string; request?: string; response?: string }[]
  ).flatMap(({ pathname, request, response }) =>
    response === undefined
      ? []
      : readBattleEvents(response, {
          pathname,
          ...(request !== undefined && { request }),
        })
  );
const only = <K extends BattleEvent["kind"]>(
  name: Recording,
  kind: K
): Of<K>[] =>
  eventsOf(name).filter((event): event is Of<K> => event.kind === kind);

const respond = (response: Any, messages: Any[] = []): string =>
  base64encode(
    WrappedResponse.toBinary(
      WrappedResponse.create({ response, root_context: { messages } })
    )
  );
const BATTLE = { bytes: new Uint8Array([1, 2]) };
const AT = Date.parse("2027-01-02T10:00:00Z");

describe("battles the player fights", () => {
  test("start with both line-ups", () => {
    const [start] = only("arena-resolve", "start");
    expect(start).toMatchObject({
      location: {
        opponent: { name: "Opponent 1" },
        pvp: "PvP",
        stage: 0,
        type: "PvpBattleLocationDataDTO",
      },
      result: "active",
    });
    expect(start?.own.map(({ hero }) => hero?.id)).toHaveLength(5);
    const [hatshepsut] = start?.own ?? [];
    expect(hatshepsut?.hero).toMatchObject({
      bodies: [{ focus: 15, id: 1 }],
      id: "Hatshepsut",
      relic: { id: "NarmerPalette", level: 10 },
    });
    expect(hatshepsut?.hero?.bodies[0]?.health).toBeCloseTo(15_066.47, 1);
    expect(hatshepsut?.hero?.gear).toHaveLength(5);
    expect(hatshepsut?.support?.bodies).toHaveLength(2);
  });

  test("end with what everybody did and has left", () => {
    const [wave] = only("arena-resolve", "wave");
    expect(wave).toMatchObject({
      inputs: [],
      isAuto: true,
      nextEnemies: [],
      result: "lost",
      speed: 1.5,
    });
    expect(wave?.fought).toBeCloseTo(10.13, 2);
    expect(wave?.clock).toBeCloseTo(42.49, 2);
    expect(wave?.totals?.ownHealth).toBe(0);
    expect(wave?.totals?.enemyHealth).toBeCloseTo(0.696, 3);
    expect(wave?.totals?.own[0]?.hero).toMatchObject({
      abilities: { NarmerPalette_10: 1 },
      id: "Hatshepsut",
    });
    // The first hero died: nothing is left of its health.
    expect(wave?.left.find(({ id }) => id === 1)?.health).toBe(0);
  });

  test("bring new enemies with each wave, and all inputs at the end", () => {
    const [first, last] = only("th-no-resolve", "wave");
    expect(first).toMatchObject({ inputs: [], result: "active", totals: null });
    expect(first?.nextEnemies.length).toBe(6);
    expect(first?.nextEnemies[0]?.hero).toBeNull();
    expect(last).toMatchObject({ isAuto: false, result: "won", stars: 3 });
    expect(last?.inputs).toHaveLength(8);
    expect(last?.inputs[0]).toMatchObject({ bodyId: 13, kind: "ability" });
    expect(last?.inputs[0]?.at).toBeCloseTo(1.27, 2);
  });

  test("tell when auto battle was switched on", () => {
    const wave = only("th-resolve-after-start", "wave").at(-1);
    expect(wave?.inputs.map(({ kind }) => kind)).toEqual(["auto"]);
  });

  test("name the place", () => {
    expect(only("campaign-no-resolve", "start")[0]?.location).toEqual({
      battlefield: "EmeraldHighlands_1_2",
      difficulty: "Normal",
      encounter: "EmeraldHighlands_1_2",
      type: "CampaignMapBattleLocationDTO",
    });
    expect(only("th-resolve", "start")[0]?.location?.hunt).toEqual({
      encounter: 18,
      stage: 0,
      tier: 8,
    });
    expect(
      only("elite-arena-resolve", "wave").map(({ location }) => location?.stage)
    ).toEqual([0, 1, 2]);
  });

  test("repeat their totals apart from the last wave", () => {
    const [wave] = only("elite-arena-resolve-after-start", "wave");
    const [totals] = only("elite-arena-resolve-after-start", "totals");
    expect(totals?.battleId).toBe(wave?.battleId ?? "");
    expect(totals?.totals.own[0]?.hero?.dealt).toBeCloseTo(
      wave?.totals?.own[0]?.hero?.dealt ?? 0,
      1
    );
  });
});

describe("the game's own logs", () => {
  test("list a battle per stage of an arena match", () => {
    const history = PvpBattleHistoryResponse.create({
      alliance_by_player_id: { 8: { name: "Reds" } },
      history: [
        {
          attacker: { id: 8n, name: "Ann" },
          battle_ended: Timestamp.fromDate(new Date(AT)),
          stage_results: [
            { battle_id: BATTLE, point_change: -7, won: false },
            { battle_id: { bytes: new Uint8Array([3]) }, won: true },
          ],
          target: { id: 9n, name: "Bob" },
        },
      ],
    });
    const request = base64encode(
      PvpBattleHistoryRequest.toBinary(
        PvpBattleHistoryRequest.create({
          event_id: 5n,
          pvp_event_component_id: "pvp_event.EliteArena",
        })
      )
    );
    const [event] = readBattleEvents(
      respond(Any.pack(history, PvpBattleHistoryResponse)),
      { pathname: "/game/pvp/get-battle-history", request }
    );
    expect(event).toMatchObject({
      battles: [
        {
          at: AT,
          attacker: { alliance: "Reds", id: "8", name: "Ann" },
          battleId: "0102",
          defender: { id: "9", name: "Bob" },
          location: { eventId: "5", pvp: "EliteArena", stage: 0 },
          points: -7,
          result: "lost",
        },
        { battleId: "03", location: { stage: 1 }, result: "won" },
      ],
      kind: "past",
    });
  });

  test("list the battles for Atlantis, without repairs and garrisons", () => {
    const entry = {
      battle_id: BATTLE,
      created_at: Timestamp.fromDate(new Date(AT)),
      opponent_player_id: 9,
      player_id: 8,
      poi_index: 4,
    };
    const log = WoABattleLogResponse.create({
      entries: [
        { ...entry, log_type: WoABattleLogTypeDTO.SLOT_BREACHED_DEFENSE },
        { ...entry, log_type: WoABattleLogTypeDTO.DAMAGED_ENEMIES },
        { ...entry, log_type: WoABattleLogTypeDTO.REPAIR_STARTED },
      ],
    });
    const [event] = readBattleEvents(
      respond(Any.pack(log, WoABattleLogResponse)),
      { pathname: "/game/woa/battle-log" }
    );
    expect(event).toMatchObject({
      battles: [
        { attacker: { id: "9" }, defender: { id: "8" }, result: "lost" },
        { attacker: { id: "8" }, defender: { id: "9" }, result: null },
      ],
    });
  });
});

test("learns who is who", () => {
  const members = AllianceMembersResponse.create({
    members: [{ player_profile: { id: 9n, name: "Bob" } }],
  });
  const player = PlayerDTO.create({
    display_name: "Ann",
    id: 8n,
    username: "guest1",
  });
  expect(
    readPlayers(
      respond(Any.pack(members, AllianceMembersResponse), [
        Any.pack(player, PlayerDTO),
      ])
    )
  ).toEqual({
    alliances: [["9"]],
    names: { 8: "Ann", 9: "Bob" },
    ownId: "8",
  });
  expect(readPlayers("%%%").ownId).toBeNull();
});
