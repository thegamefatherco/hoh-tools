import { groupBattles } from "@hoh-tools/battle-log/log-stats";
import type { BattleGroup } from "@hoh-tools/battle-log/log-stats";
import { modeLabel, placeLabel } from "@hoh-tools/battle-log/modes";
import type { BattleModeId } from "@hoh-tools/battle-log/modes";
import { unitName } from "@hoh-tools/battle-log/names";
import type { BattleSummary } from "@hoh-tools/battle-log/record";

/** What the list shows. An empty text, or null, lets everything through. */
export interface BattleFilters {
  /** Only battles of the last so many days. */
  days: number | null;
  detail: "replay" | null;
  mode: BattleModeId | null;
  result: "lost" | "won" | null;
  /** Words in the names of players, heroes, modes and places. */
  search: string;
  server: string | null;
}

export const NO_FILTERS: BattleFilters = {
  days: null,
  detail: null,
  mode: null,
  result: null,
  search: "",
  server: null,
};

const DAY_MS = 24 * 60 * 60 * 1000;

const textOf = ({
  ally,
  enemyHeroes,
  location,
  mode,
  opponent,
  ownHeroes,
}: BattleSummary): string =>
  [
    ally?.name,
    opponent?.name,
    opponent?.alliance,
    modeLabel(mode),
    placeLabel(location),
    ...ownHeroes.map(unitName),
    ...enemyHeroes.map(unitName),
  ]
    .join(" ")
    .toLowerCase();

/** The battles that pass, newest first, with the stages of a match together. */
export const filterBattles = (
  battles: readonly BattleSummary[],
  { days, detail, mode, result, search, server }: BattleFilters,
  now: number
): BattleSummary[] => {
  const words = search.toLowerCase().split(/\s+/u).filter(Boolean);
  return battles.filter((battle) => {
    const isWanted =
      (mode === null || battle.mode === mode) &&
      (result === null || battle.result === result) &&
      (detail === null || battle.detail === detail) &&
      (server === null || battle.server === server) &&
      (days === null || battle.at > now - days * DAY_MS);
    if (!isWanted || words.length === 0) {
      return isWanted;
    }
    const text = textOf(battle);
    return words.every((word) => text.includes(word));
  });
};

export const toGroups = (battles: readonly BattleSummary[]): BattleGroup[] =>
  groupBattles(battles);
