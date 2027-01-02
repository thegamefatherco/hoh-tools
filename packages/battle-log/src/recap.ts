import type {
  BattleBody,
  BattleSquad,
  BattleTotals,
  SquadTotals,
  UnitTotals,
} from "@hoh-tools/gamedata/proto/battle-types";

import { unitName } from "./names.ts";
import type { BattleDetails } from "./record.ts";

/** A battle told from what is known at the end of each wave. */

/** A hero or a group of soldiers at the start and the end of a wave. */
export interface UnitRecap {
  /** How many of the soldiers, or 1 for a hero, are alive at the start and the end. */
  alive: [start: number, end: number | null];
  focus: [start: number, end: number | null];
  health: [start: number, end: number | null];
  isHero: boolean;
  key: string;
  name: string;
  /** "Hatshepsut". */
  unitId: string;
}

export interface WaveRecap {
  enemies: UnitRecap[];
  own: UnitRecap[];
}

const sumOf = (
  bodies: readonly BattleBody[],
  part: "focus" | "health"
): number => bodies.reduce((sum, body) => sum + body[part], 0);
const aliveIn = (bodies: readonly BattleBody[]): number =>
  bodies.filter(({ health }) => health > 0).length;

/** Each wave from start to end; the player's own start where the last wave left them. */
export const recapWaves = ({ own, waves }: BattleDetails): WaveRecap[] => {
  let before: ReadonlyMap<number, BattleBody> = new Map();
  return waves.map(({ enemies, left }) => {
    const start = before;
    const end =
      left === null ? null : new Map(left.map((body) => [body.id, body]));
    const rowsOf = (
      squads: readonly BattleSquad[],
      side: string
    ): UnitRecap[] =>
      squads.flatMap(({ hero, slot, support }) =>
        [hero, support].flatMap((unit): UnitRecap[] => {
          if (unit === null) {
            return [];
          }
          const isHero = unit === hero;
          const first = unit.bodies.map((body) => start.get(body.id) ?? body);
          const last =
            end === null
              ? null
              : unit.bodies.map(
                  ({ id }) => end.get(id) ?? { focus: 0, health: 0, id }
                );
          return [
            {
              alive: [aliveIn(first), last === null ? null : aliveIn(last)],
              focus: [
                sumOf(first, "focus"),
                last === null ? null : sumOf(last, "focus"),
              ],
              health: [
                sumOf(first, "health"),
                last === null ? null : sumOf(last, "health"),
              ],
              isHero,
              key: `${side}-${slot}-${isHero ? "hero" : "support"}`,
              name: unitName(unit.id),
              unitId: unit.id,
            },
          ];
        })
      );
    const recap = {
      enemies: rowsOf(enemies, "enemy"),
      own: rowsOf(own, "own"),
    };
    before = end ?? start;
    return recap;
  });
};

/** What a hero did together with their soldiers, and what they summoned. */
export interface SquadRecap {
  abilities: { count: number; id: string }[];
  dealt: number;
  healed: number;
  heroId: string | null;
  key: string;
  name: string;
  /** Of what the whole team dealt, from 0 to 1. */
  share: number;
  /** What the soldiers did of it. */
  support: { dealt: number; name: string; taken: number } | null;
  taken: number;
}

const withSpawned = (unit: UnitTotals | null): UnitTotals[] =>
  unit === null ? [] : [unit, ...unit.spawned.flatMap(withSpawned)];

const total = (
  units: readonly UnitTotals[],
  part: "dealt" | "healed" | "taken"
): number => units.reduce((sum, unit) => sum + unit[part], 0);

const abilitiesOf = (units: readonly UnitTotals[]): SquadRecap["abilities"] => {
  const counts = new Map<string, number>();
  for (const { abilities } of units) {
    for (const [id, count] of Object.entries(abilities)) {
      counts.set(id, (counts.get(id) ?? 0) + count);
    }
  }
  return [...counts]
    .map(([id, count]) => ({ count, id }))
    .toSorted((left, right) => right.count - left.count);
};

/** One side's squads, those that dealt the most first. */
export const recapSquads = (squads: readonly SquadTotals[]): SquadRecap[] => {
  const rows = squads.flatMap(({ hero, support }, index) => {
    const leader = hero ?? support;
    if (leader === null) {
      return [];
    }
    const units = [...withSpawned(hero), ...withSpawned(support)];
    return [
      {
        abilities: abilitiesOf(units),
        dealt: total(units, "dealt"),
        healed: total(units, "healed"),
        heroId: hero?.id ?? null,
        key: `${leader.id}-${index}`,
        name: unitName(leader.id),
        support:
          hero === null || support === null
            ? null
            : {
                dealt: support.dealt,
                name: unitName(support.id),
                taken: support.taken,
              },
        taken: total(units, "taken"),
      },
    ];
  });
  const teamDealt = rows.reduce((sum, { dealt }) => sum + dealt, 0);
  return rows
    .map((row) => ({
      ...row,
      share: teamDealt === 0 ? 0 : row.dealt / teamDealt,
    }))
    .toSorted((left, right) => right.dealt - left.dealt);
};

export interface TeamTotals {
  dealt: number;
  healed: number;
  /** Health left, as a share of the start. */
  health: number;
  taken: number;
}

export const teamTotals = (
  totals: BattleTotals
): { enemies: TeamTotals; own: TeamTotals } => {
  const team = (squads: readonly SquadTotals[], health: number): TeamTotals => {
    const units = squads.flatMap(({ hero, support }) => [
      ...withSpawned(hero),
      ...withSpawned(support),
    ]);
    return {
      dealt: total(units, "dealt"),
      healed: total(units, "healed"),
      health,
      taken: total(units, "taken"),
    };
  };
  return {
    enemies: team(totals.enemies, totals.enemyHealth),
    own: team(totals.own, totals.ownHealth),
  };
};

/** Who a body is, for the inputs, which only have its id. */
export const bodyNames = ({
  own,
  waves,
}: BattleDetails): Map<number, string> => {
  const names = new Map<number, string>();
  for (const { hero, support } of [
    ...own,
    ...waves.flatMap(({ enemies }) => enemies),
  ]) {
    for (const unit of [hero, support]) {
      for (const { id } of unit?.bodies ?? []) {
        names.set(id, unitName(unit?.id ?? ""));
      }
    }
  }
  return names;
};
