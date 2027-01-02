import { BATTLE_MODES } from "./modes.ts";
import type { BattleModeId } from "./modes.ts";
import { unitName } from "./names.ts";
import type { BattleSummary } from "./record.ts";

/** What the list of battles says as a whole. */

export interface WinRate {
  battles: number;
  key: string;
  label: string;
  wins: number;
}

export interface LogStats {
  byEnemyHero: WinRate[];
  byMode: WinRate[];
  byOwnHero: WinRate[];
  total: WinRate;
}

/** Battles of the player's own that are over; those of allies say nothing about the player. */
const isCounted = ({ ally, result }: BattleSummary): boolean =>
  ally === undefined && (result === "won" || result === "lost");

const count = (
  battles: readonly BattleSummary[],
  keysOf: (battle: BattleSummary) => readonly string[],
  labelOf: (key: string) => string
): WinRate[] => {
  const rates = new Map<string, WinRate>();
  for (const battle of battles) {
    for (const key of keysOf(battle)) {
      const rate = rates.get(key) ?? {
        battles: 0,
        key,
        label: labelOf(key),
        wins: 0,
      };
      rate.battles += 1;
      rate.wins += battle.result === "won" ? 1 : 0;
      rates.set(key, rate);
    }
  }
  return [...rates.values()].toSorted(
    (left, right) =>
      right.battles - left.battles || left.label.localeCompare(right.label)
  );
};

export const logStats = (summaries: readonly BattleSummary[]): LogStats => {
  const battles = summaries.filter(isCounted);
  const modes = new Map<string, string>(
    BATTLE_MODES.map(({ id, label }) => [id, label])
  );
  return {
    byEnemyHero: count(battles, ({ enemyHeroes }) => enemyHeroes, unitName),
    byMode: count(
      battles,
      ({ mode }) => [mode],
      (mode) => modes.get(mode) ?? mode
    ),
    byOwnHero: count(battles, ({ ownHeroes }) => ownHeroes, unitName),
    total: {
      battles: battles.length,
      key: "total",
      label: "All battles",
      wins: battles.filter(({ result }) => result === "won").length,
    },
  };
};

/** One row of the list: a battle, or the stages of an Elite Arena match. */
export interface BattleGroup {
  battles: BattleSummary[];
  key: string;
}

/** The stages of a match are fought one after the other. */
const MATCH_MS = 60 * 60 * 1000;
const MATCH_MODE: BattleModeId = "elite-arena";

const isSameMatch = (newer: BattleSummary, older: BattleSummary): boolean =>
  newer.mode === MATCH_MODE &&
  older.mode === MATCH_MODE &&
  newer.server === older.server &&
  newer.side === older.side &&
  newer.opponent?.id === older.opponent?.id &&
  (newer.location.stage ?? 0) > (older.location.stage ?? 0) &&
  newer.at - older.at < MATCH_MS;

/** The newest first; the stages of a match together, in the order they were fought. */
export const groupBattles = (
  summaries: readonly BattleSummary[]
): BattleGroup[] => {
  const sorted = summaries.toSorted(
    (left, right) =>
      right.at - left.at ||
      (right.location.stage ?? 0) - (left.location.stage ?? 0)
  );
  const groups: BattleGroup[] = [];
  for (const battle of sorted) {
    const last = groups.at(-1);
    const [next] = last?.battles ?? [];
    if (last !== undefined && next !== undefined && isSameMatch(next, battle)) {
      last.battles.unshift(battle);
      last.key = battle.id;
    } else {
      groups.push({ battles: [battle], key: battle.id });
    }
  }
  return groups;
};
