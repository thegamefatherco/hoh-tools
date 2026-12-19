import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import {
  BatchResponse,
  WrappedResponse,
} from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { HeroTreasureHuntEncounterLocationDTO } from "./generated/ts/hero_treasure_hunt.ts";
import {
  NegotiationGameDTO,
  NegotiationGameSlotResult,
  NegotiationGameState,
} from "./generated/ts/negotiation_game.ts";
import { UUID } from "./generated/ts/uuid.ts";
import { readNegotiationGame } from "./negotiation-events.ts";

const { NegotiationGameSlotResult_CORRECT: CORRECT } =
  NegotiationGameSlotResult;
const { NegotiationGameSlotResult_OTHER: OTHER } = NegotiationGameSlotResult;
const { NegotiationGameSlotResult_NOT_INCLUDED: NOT_INCLUDED } =
  NegotiationGameSlotResult;

const encode = (response?: Any): string =>
  base64encode(WrappedResponse.toBinary(WrappedResponse.create({ response })));

const game = NegotiationGameDTO.create({
  game_id: UUID.create({ bytes: new Uint8Array([0, 1, 171, 255]) }),
  location: Any.pack(
    HeroTreasureHuntEncounterLocationDTO.create({
      difficulty: 4,
      encounter: 2,
      event_id: 7n,
      stage: 1,
    }),
    HeroTreasureHuntEncounterLocationDTO
  ),
  state: NegotiationGameState.NegotiationGameState_RUNNING,
  turns: [
    {
      results: [
        { gift_id: "NegotiationGift_B", result: NOT_INCLUDED, slot: 1 },
        {
          gift_id: "negotiation_game_gifts.NegotiationGift_A",
          result: CORRECT,
          slot: 0,
        },
      ],
      turn_index: 1,
    },
    {
      results: [{ gift_id: "NegotiationGift_C", result: OTHER, slot: 0 }],
      turn_index: 0,
    },
  ],
  turns_left: 1,
});

const packed = Any.pack(game, NegotiationGameDTO);

describe("readNegotiationGame", () => {
  test("reads the game of a turn response", () => {
    expect(readNegotiationGame(encode(packed))).toEqual({
      gameId: "0001abff",
      location: { difficulty: 4, encounter: 2, stage: 1 },
      state: "running",
      turns: [
        { results: [{ color: "O", giftId: "NegotiationGift_C", slot: 0 }] },
        {
          results: [
            { color: "G", giftId: "NegotiationGift_A", slot: 0 },
            { color: "R", giftId: "NegotiationGift_B", slot: 1 },
          ],
        },
      ],
      turnsLeft: 1,
    });
  });

  test("leaves the location out when it is not a Treasure Hunt encounter", () => {
    const elsewhere = NegotiationGameDTO.create({
      ...game,
      location: Any.pack(UUID.create(), UUID),
    });
    const read = readNegotiationGame(
      encode(Any.pack(elsewhere, NegotiationGameDTO))
    );
    expect(read?.location).toBeNull();
  });

  test("finds the game inside a batch response", () => {
    const batch = BatchResponse.create({
      responses: [
        { response: WrappedResponse.create() },
        { response: WrappedResponse.create({ response: packed }) },
      ],
    });
    const read = readNegotiationGame(encode(Any.pack(batch, BatchResponse)));
    expect(read?.gameId).toBe("0001abff");
  });

  test("returns null for other responses", () => {
    expect(readNegotiationGame(encode())).toBeNull();
    expect(
      readNegotiationGame(encode(Any.pack(UUID.create(), UUID)))
    ).toBeNull();
    expect(readNegotiationGame("not protobuf!")).toBeNull();
  });
});
