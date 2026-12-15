import { readWrapped } from "./equipment-events.ts";
import { BatchResponse } from "./generated/ts/communication.ts";
import type { WrappedResponse } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { HeroTreasureHuntEncounterLocationDTO } from "./generated/ts/hero_treasure_hunt.ts";
import {
  NegotiationGameDTO,
  NegotiationGameSlotResult,
  NegotiationGameState,
} from "./generated/ts/negotiation_game.ts";
import type { UUID } from "./generated/ts/uuid.ts";

/**
 * Reads the negotiation game a response carries. `/game/negotiation-game/start` and
 * `/game/negotiation-game/turn` answer with the whole game: every turn played so far, each slot
 * with the gift offered and the feedback the game gave.
 */

/** Feedback on one slot: green (correct), orange (in the solution elsewhere), red (not in it). */
export type SlotColor = "G" | "O" | "R";

export type NegotiationState = "canceled" | "out-of-turns" | "running" | "won";

export interface NegotiationSlotResult {
  color: SlotColor;
  /** Gift definition id without its "negotiation_game_gifts." prefix. */
  giftId: string;
  slot: number;
}

export interface NegotiationTurn {
  /** One result per slot, in slot order. */
  results: NegotiationSlotResult[];
}

/** Where a Treasure Hunt negotiation is: 0-based difficulty, stage and encounter. */
export interface NegotiationLocation {
  difficulty: number;
  encounter: number;
  stage: number;
}

/** A negotiation game as the game sent it. Plain JSON, so it can be stored. */
export interface NegotiationGameUpdate {
  gameId: string;
  /** Null when the game is not a Treasure Hunt encounter. */
  location: NegotiationLocation | null;
  state: NegotiationState;
  /** Turns played, in order. */
  turns: NegotiationTurn[];
  turnsLeft: number;
}

const GIFT_PREFIX = "negotiation_game_gifts.";
const HEX_RADIX = 16;
const BYTE_HEX_LENGTH = 2;

const COLORS: Record<NegotiationGameSlotResult, SlotColor> = {
  [NegotiationGameSlotResult.NegotiationGameSlotResult_CORRECT]: "G",
  [NegotiationGameSlotResult.NegotiationGameSlotResult_OTHER]: "O",
  [NegotiationGameSlotResult.NegotiationGameSlotResult_NOT_INCLUDED]: "R",
};

const STATES: Record<NegotiationGameState, NegotiationState> = {
  [NegotiationGameState.NegotiationGameState_RUNNING]: "running",
  [NegotiationGameState.NegotiationGameState_WON]: "won",
  [NegotiationGameState.NegotiationGameState_OUT_OF_TURNS]: "out-of-turns",
  [NegotiationGameState.NegotiationGameState_CANCELED]: "canceled",
};

const hexOf = (uuid: UUID | undefined): string =>
  Array.from(uuid?.bytes ?? [], (byte) =>
    byte.toString(HEX_RADIX).padStart(BYTE_HEX_LENGTH, "0")
  ).join("");

const giftIdOf = (id: string): string =>
  id.startsWith(GIFT_PREFIX) ? id.slice(GIFT_PREFIX.length) : id;

const locationOf = (location: Any | undefined): NegotiationLocation | null => {
  if (
    location === undefined ||
    !Any.contains(location, HeroTreasureHuntEncounterLocationDTO)
  ) {
    return null;
  }
  const { difficulty, encounter, stage } = Any.unpack(
    location,
    HeroTreasureHuntEncounterLocationDTO
  );
  return { difficulty, encounter, stage };
};

/** Every response of a wrapped response: nested batch responses first, in order. */
const collectResponses = (wrapped: WrappedResponse): Any[] => {
  if (wrapped.response === undefined) {
    return [];
  }
  if (!Any.contains(wrapped.response, BatchResponse)) {
    return [wrapped.response];
  }
  return Any.unpack(wrapped.response, BatchResponse).responses.flatMap(
    ({ response }) => (response === undefined ? [] : collectResponses(response))
  );
};

const toUpdate = (dto: NegotiationGameDTO): NegotiationGameUpdate => ({
  gameId: hexOf(dto.game_id),
  location: locationOf(dto.location),
  state: STATES[dto.state] ?? "running",
  turns: dto.turns
    .toSorted((a, b) => a.turn_index - b.turn_index)
    .map((turn) => ({
      results: turn.results
        .toSorted((a, b) => a.slot - b.slot)
        .map((result) => ({
          color: COLORS[result.result] ?? "R",
          giftId: giftIdOf(result.gift_id),
          slot: result.slot,
        })),
    })),
  turnsLeft: dto.turns_left,
});

/** The negotiation game a captured response (base64) carries, or null when it has none. */
export const readNegotiationGame = (
  base64: string
): NegotiationGameUpdate | null => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return null;
  }
  const game = collectResponses(wrapped).findLast((any) =>
    Any.contains(any, NegotiationGameDTO)
  );
  return game === undefined
    ? null
    : toUpdate(Any.unpack(game, NegotiationGameDTO));
};
