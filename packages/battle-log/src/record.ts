import type {
  BattleBody,
  BattleInput,
  BattleLocation,
  BattlePlayer,
  BattleResult,
  BattleSquad,
  BattleTotals,
} from "@hoh-tools/gamedata/proto/battle-types";

import type { BattleModeId } from "./modes.ts";

/** What is kept of a battle: a summary for the list, and the rest for when it is opened. */

/** How much is known: a whole recording, each wave's end, only who fought, or not even that. */
export type BattleDetail = "lineup" | "none" | "recap" | "replay";

/** By hand, on auto battle, or computed at once with the game's Resolve button. */
export type BattleStyle = "auto" | "played" | "resolved";

export interface BattleSummary {
  /** Somebody of the alliance who fought it, when it wasn't the player. */
  ally?: BattlePlayer;
  /** When it began, or ended for battles from the game's logs; milliseconds since the epoch. */
  at: number;
  detail: BattleDetail;
  /** Seconds of fighting. */
  duration?: number;
  enemyHeroes: string[];
  id: string;
  isPinned?: boolean;
  location: BattleLocation;
  mode: BattleModeId;
  opponent?: BattlePlayer;
  ownHeroes: string[];
  /** What it did to the player's rating. */
  points?: number;
  /** Null when the game doesn't tell. */
  result: BattleResult | null;
  server: string;
  /** Null when it can't be told. */
  side: "attack" | "defense" | null;
  stars: number;
  style?: BattleStyle;
}

export interface WaveRecord {
  /** Seconds since the battle began when it ended, on the clock that runs during abilities too. */
  clock: number | null;
  enemies: BattleSquad[];
  /** Everybody's health and Focus at its end; null while it is being fought. */
  left: BattleBody[] | null;
}

export interface BattleDetails {
  id: string;
  inputs: BattleInput[];
  own: BattleSquad[];
  /** The game's recording, as it was sent. */
  replay?: Uint8Array;
  totals: BattleTotals | null;
  waves: WaveRecord[];
}

export interface BattleRecord {
  details: BattleDetails;
  summary: BattleSummary;
}

const DETAILS: readonly BattleDetail[] = ["none", "lineup", "recap", "replay"];

export const detailOf = ({
  own,
  replay,
  totals,
  waves,
}: BattleDetails): BattleDetail => {
  if (replay !== undefined) {
    return "replay";
  }
  if (totals !== null || waves.some(({ left }) => left !== null)) {
    return "recap";
  }
  return own.length > 0 || waves.length > 0 ? "lineup" : "none";
};

/** Whether the first tells more than the second. */
export const isMoreDetailed = (
  detail: BattleDetail,
  than: BattleDetail
): boolean => DETAILS.indexOf(detail) > DETAILS.indexOf(than);
