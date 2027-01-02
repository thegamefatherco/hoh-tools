import type { Matchup, SquadStats } from "@hoh-tools/battle-log/replay-stats";

/** What one squad did to another. */
export interface MatchupRow {
  attacker: SquadStats;
  hits: number;
  key: string;
  target: SquadStats;
  total: number;
}

/** The matchups with their squads, in the same order. */
export const matchupRows = (
  matchups: readonly Matchup[],
  squads: readonly SquadStats[]
): MatchupRow[] => {
  const byKey = new Map(squads.map((squad) => [squad.key, squad]));
  return matchups.flatMap(({ from, hits, to, total }) => {
    const attacker = byKey.get(from);
    const target = byKey.get(to);
    return attacker === undefined || target === undefined
      ? []
      : [{ attacker, hits, key: `${from}>${to}`, target, total }];
  });
};
