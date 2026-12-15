import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { WrappedResponse } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import { HeroTreasureHuntEventStateDTO } from "./generated/ts/hero_treasure_hunt.ts";
import { InGameEventPush } from "./generated/ts/ingame_event.ts";
import { readHuntProgress } from "./hunt-events.ts";

const at = (day: string): Timestamp =>
  Timestamp.fromDate(new Date(`${day}T12:00:00Z`));

const encode = (messages: Any[]): string =>
  base64encode(
    WrappedResponse.toBinary(
      WrappedResponse.create({ root_context: { messages } })
    )
  );

const FULL_HEALTH = 65_536n;

const played = HeroTreasureHuntEventStateDTO.create({
  difficulty: 5,
  encounter: 3,
  exhaustion_states: [
    {
      exhaustion_duration: 2,
      hero_unit_definition_id: "unit.Unit_AttilaTheHun",
    },
    { hero_unit_definition_id: "unit.Unit_SaintLucy" },
  ],
  stage: 1,
  stored_stats: [
    {
      hero_unit_definition_id: "unit.Unit_PhilipIIOfMacedon",
      unit_stat_definition_id: "unit_stat.HitPoints",
      value: {},
    },
    {
      hero_unit_definition_id: "unit.Unit_HuaMulan",
      unit_stat_definition_id: "unit_stat.HitPoints",
      value: { raw_value: FULL_HEALTH },
    },
  ],
});

const pushOf = (states: HeroTreasureHuntEventStateDTO[]): Any =>
  Any.pack(
    InGameEventPush.create({
      events: [
        { component_states: {}, id: 1n, state: 0 },
        ...states.map((state, index) => ({
          component_states: {
            "hero_treasure_hunt.TreasureHunt": Any.pack(
              state,
              HeroTreasureHuntEventStateDTO
            ),
          },
          end: at("2026-12-10"),
          id: BigInt(100 + index),
          start: at("2026-12-04"),
        })),
      ],
    }),
    InGameEventPush
  );

describe("readHuntProgress", () => {
  test("reads where the player is, who rests and who is down", () => {
    expect(readHuntProgress(encode([pushOf([played])]))).toEqual([
      {
        defeated: ["PhilipIIOfMacedon"],
        encounter: 3,
        endsAt: Date.UTC(2026, 11, 10, 12),
        eventId: "100",
        exhausted: { AttilaTheHun: 2 },
        stage: 1,
        startsAt: Date.UTC(2026, 11, 4, 12),
        tier: 5,
      },
    ]);
  });

  test("reads every hunt of the list", () => {
    const hunts = readHuntProgress(
      encode([pushOf([played, HeroTreasureHuntEventStateDTO.create()])])
    );
    expect(hunts.map((hunt) => hunt.eventId)).toEqual(["100", "101"]);
    expect(hunts[1]).toMatchObject({ encounter: 0, stage: 0, tier: 0 });
  });

  test("finds nothing in other or broken responses", () => {
    expect(readHuntProgress(encode([pushOf([])]))).toEqual([]);
    expect(readHuntProgress(encode([]))).toEqual([]);
    expect(readHuntProgress("AAAA")).toEqual([]);
  });
});
