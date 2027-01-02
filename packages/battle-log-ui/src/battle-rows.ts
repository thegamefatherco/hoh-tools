/** What the battle list shows, sorts and filters by. */
import { groupBattles } from "@hoh-tools/battle-log/log-stats";
import { modeLabel, placeLabel } from "@hoh-tools/battle-log/modes";
import { unitName } from "@hoh-tools/battle-log/names";
import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { timeAgo } from "@hoh-tools/equipment-ui/format";

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back to look. A battle of today is in all of them. */
export const PERIODS = [
  { days: 1, label: "Last day", value: "day" },
  { days: 7, label: "Last 7 days", value: "week" },
  { days: 30, label: "Last 30 days", value: "month" },
] as const;

export interface BattleRow {
  /** "5 minutes ago". */
  ago: string;
  battle: BattleSummary;
  /** The same for the stages of an Elite Arena match. */
  matchKey: string;
  /** The `PERIODS` it is in. */
  periods: string[];
}

/** Newest first, with the stages of a match together, in the order they were fought. */
export const battleRows = (
  battles: readonly BattleSummary[],
  now: number
): BattleRow[] =>
  groupBattles(battles).flatMap((group) =>
    group.battles.map((battle) => ({
      ago: timeAgo(battle.at, now),
      battle,
      matchKey: group.key,
      periods: PERIODS.filter(
        ({ days }) => battle.at > now - days * DAY_MS
      ).map(({ value }) => value),
    }))
  );

/** The battles that are followed by another stage of their match. */
export const joinedBattles = (rows: readonly BattleRow[]): Set<string> =>
  new Set(
    rows
      .filter(({ matchKey }, index) => rows[index + 1]?.matchKey === matchKey)
      .map(({ battle }) => battle.id)
  );

/** Players, heroes, the kind of battle and the place, so "ann hatshepsut" finds one. */
export const battleSearchText = ({
  battle: { ally, enemyHeroes, location, mode, opponent, ownHeroes },
}: BattleRow): string =>
  [
    ally?.name,
    opponent?.name,
    opponent?.alliance,
    modeLabel(mode),
    placeLabel(location),
    ...[...ownHeroes, ...enemyHeroes].map(unitName),
  ].join(" ");

/** The values battles can be filtered by, by column id. */
export const BATTLE_VALUES = {
  detail: ({ battle }: BattleRow): string => battle.detail,
  enemyHeroes: ({ battle }: BattleRow): string[] => battle.enemyHeroes,
  fighter: ({ battle }: BattleRow): string =>
    battle.ally === undefined ? "you" : "ally",
  mode: ({ battle }: BattleRow): string => battle.mode,
  ownHeroes: ({ battle }: BattleRow): string[] => battle.ownHeroes,
  period: ({ periods }: BattleRow): string[] => periods,
  pinned: ({ battle }: BattleRow): string =>
    battle.isPinned === true ? "yes" : "no",
  result: ({ battle }: BattleRow): string => battle.result ?? "unknown",
  server: ({ battle }: BattleRow): string => battle.server,
  side: ({ battle }: BattleRow): string => battle.side ?? "",
  style: ({ battle }: BattleRow): string => battle.style ?? "",
} as const;

/** What the options that depend on the battles are called, by column id. */
export const BATTLE_OPTION_LABELS = {
  enemyHeroes: unitName,
  ownHeroes: unitName,
  server: (server: string): string => server,
} as const;
