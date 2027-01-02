import type { ReplayUnit } from "@hoh-tools/gamedata/proto/battle-replay";

import { unitName } from "./names.ts";
import type { HealthChange, Timeline } from "./timeline.ts";

/** What can be counted in a recording. Times are in milliseconds since the battle began. */

export type Side = "enemy" | "own";

/** What a hero and their soldiers did, or what soldiers without a hero did. */
export interface SquadStats {
  /** How long the last of them lived. */
  aliveFor: number;
  attacks: number;
  /** Times an ability was used, and when for the first time. */
  casts: number;
  /** How long its units were stunned, frozen and the like, all together. */
  controlled: number;
  crits: number;
  dealt: number;
  /** Attacks on it that missed. */
  dodged: number;
  firstCast: number | null;
  healed: number;
  heroId: string | null;
  isAlive: boolean;
  key: string;
  name: string;
  side: Side;
  /** By ability id, most damage first; null is the basic attack. */
  sources: { ability: string | null; dealt: number; healed: number }[];
  taken: number;
  targets: number;
}

export interface Kill {
  /** Null for the basic attack, or when it can't be told. */
  ability: string | null;
  at: number;
  by: string | null;
  isHero: boolean;
  name: string;
  side: Side;
}

/** Damage one squad did to another, by the keys of both. */
export interface Matchup {
  from: string;
  hits: number;
  to: string;
  total: number;
}

export interface TeamPoint {
  at: number;
  /** Damage per second since the last point. */
  enemyDamage: number;
  enemyHealth: number;
  ownDamage: number;
  /** Health of the whole side, from 0 to 1. */
  ownHealth: number;
}

export interface ReplayStats {
  kills: Kill[];
  matchups: Matchup[];
  series: TeamPoint[];
  squads: SquadStats[];
}

const MS_PER_SECOND = 1000;
/** Points of a chart: more can't be told apart. */
const SERIES_POINTS = 60;

export const sideOf = ({ isOwn }: Pick<ReplayUnit, "isOwn">): Side =>
  isOwn ? "own" : "enemy";

export const squadKey = (unit: ReplayUnit): string =>
  `${sideOf(unit)}-${unit.wave}-${unit.slot}`;

interface Counter extends Omit<SquadStats, "sources" | "targets"> {
  living: Set<number>;
  sources: Map<string | null, { dealt: number; healed: number }>;
  targets: Set<number>;
}

const startCounters = ({
  duration,
  units,
  waves,
}: Timeline): Map<string, Counter> => {
  const counters = new Map<string, Counter>();
  for (const unit of units) {
    const key = squadKey(unit);
    const counter = counters.get(key) ?? {
      aliveFor: duration - (waves[unit.wave]?.start ?? 0),
      attacks: 0,
      casts: 0,
      controlled: 0,
      crits: 0,
      dealt: 0,
      dodged: 0,
      firstCast: null,
      healed: 0,
      heroId: null,
      isAlive: true,
      key,
      living: new Set<number>(),
      name: unitName(unit.unitId),
      side: sideOf(unit),
      sources: new Map<string | null, { dealt: number; healed: number }>(),
      taken: 0,
      targets: new Set<number>(),
    };
    counter.living.add(unit.id);
    if (unit.isHero) {
      counter.heroId = unit.unitId;
      counter.name = unitName(unit.unitId);
    }
    counters.set(key, counter);
  }
  return counters;
};

const countHealth = (
  changes: readonly HealthChange[],
  squadOf: (unit: number | null) => Counter | undefined
): Matchup[] => {
  const matchups = new Map<string, Matchup>();
  for (const {
    ability,
    change,
    from,
    isBasic,
    isCrit,
    isDodge,
    to,
  } of changes) {
    const actor = squadOf(from);
    const target = squadOf(to);
    const damage = Math.max(0, -change);
    const healing = Math.max(0, change);
    if (target !== undefined) {
      target.taken += damage;
      target.dodged += isDodge ? 1 : 0;
    }
    if (actor === undefined) {
      continue;
    }
    actor.dealt += damage;
    actor.healed += healing;
    actor.attacks += isBasic ? 1 : 0;
    actor.crits += isBasic && isCrit ? 1 : 0;
    const source = isBasic ? null : (ability ?? "");
    const sums = actor.sources.get(source) ?? { dealt: 0, healed: 0 };
    sums.dealt += damage;
    sums.healed += healing;
    actor.sources.set(source, sums);
    if (damage > 0 && target !== undefined) {
      actor.targets.add(to);
      const key = `${actor.key}>${target.key}`;
      const matchup = matchups.get(key) ?? {
        from: actor.key,
        hits: 0,
        to: target.key,
        total: 0,
      };
      matchup.hits += 1;
      matchup.total += damage;
      matchups.set(key, matchup);
    }
  }
  return [...matchups.values()].toSorted(
    (left, right) => right.total - left.total
  );
};

const seriesOf = (
  { duration, health, units, waves }: Timeline,
  sides: ReadonlyMap<number, Side>
): TeamPoint[] => {
  if (duration === 0) {
    return [];
  }
  const step = Math.max(MS_PER_SECOND / 2, duration / SERIES_POINTS);
  const max: Record<Side, number> = { enemy: 0, own: 0 };
  const left = new Map<number, number>();
  for (const unit of units) {
    max[sideOf(unit)] += unit.maxHealth ?? 0;
    left.set(unit.id, unit.maxHealth ?? 0);
  }
  const limits = new Map(
    units.map(({ id, maxHealth }) => [id, maxHealth ?? 0])
  );
  const sums = { ...max };
  const points: TeamPoint[] = [
    { at: 0, enemyDamage: 0, enemyHealth: 1, ownDamage: 0, ownHealth: 1 },
  ];
  let index = 0;
  const count = Math.ceil(duration / step);
  for (let point = 1; point <= count; point += 1) {
    const at = Math.min(duration, point * step);
    const damage: Record<Side, number> = { enemy: 0, own: 0 };
    for (; index < health.length; index += 1) {
      const change = health[index];
      if (change === undefined || change.at > at) {
        break;
      }
      const side = sides.get(change.to);
      const before = left.get(change.to);
      if (side === undefined || before === undefined) {
        continue;
      }
      const after = Math.min(
        limits.get(change.to) ?? before,
        Math.max(0, before + change.change)
      );
      left.set(change.to, after);
      sums[side] += after - before;
      // What a side takes, the other one dealt.
      damage[side === "own" ? "enemy" : "own"] += Math.max(0, -change.change);
    }
    const seconds = (at - (points.at(-1)?.at ?? 0)) / MS_PER_SECOND;
    const share = (side: Side): number =>
      max[side] === 0 ? 0 : sums[side] / max[side];
    points.push({
      at,
      enemyDamage: seconds === 0 ? 0 : damage.enemy / seconds,
      enemyHealth: share("enemy"),
      ownDamage: seconds === 0 ? 0 : damage.own / seconds,
      ownHealth: share("own"),
    });
  }
  return waves.length === 0 ? [] : points;
};

/** Damage by who took it, in order: the last before a death says who did it. */
const damageByTarget = (
  health: readonly HealthChange[]
): ReadonlyMap<number, HealthChange[]> => {
  const byTarget = new Map<number, HealthChange[]>();
  for (const change of health) {
    if (change.change < 0) {
      const list = byTarget.get(change.to) ?? [];
      list.push(change);
      byTarget.set(change.to, list);
    }
  }
  return byTarget;
};

/** Counts abilities, control and deaths into the squads, and lists the deaths. */
const countEvents = (
  { duration, events, health, units, waves }: Timeline,
  squadOf: (unit: number | null) => Counter | undefined
): Kill[] => {
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const damage = damageByTarget(health);
  const kills: Kill[] = [];
  const controls = new Map<string, { since: number; unit: number }>();

  const release = (key: string, at: number): void => {
    const control = controls.get(key);
    const squad = squadOf(control?.unit ?? null);
    if (control !== undefined && squad !== undefined) {
      squad.controlled += at - control.since;
    }
    controls.delete(key);
  };
  const cast = (by: number | null, at: number): void => {
    const squad = squadOf(by);
    if (squad !== undefined) {
      squad.casts += 1;
      squad.firstCast ??= at;
    }
  };
  const fall = (id: number, at: number): void => {
    const unit = unitById.get(id);
    const squad = squadOf(id);
    if (unit === undefined || squad === undefined) {
      return;
    }
    for (const [key, control] of controls) {
      if (control.unit === id) {
        release(key, at);
      }
    }
    const blow = damage.get(id)?.findLast((change) => change.at <= at);
    kills.push({
      ability: blow?.ability ?? null,
      at,
      by: squadOf(blow?.from ?? null)?.name ?? null,
      isHero: unit.isHero,
      name: unitName(unit.unitId),
      side: squad.side,
    });
    squad.living.delete(id);
    if (squad.living.size === 0) {
      squad.isAlive = false;
      squad.aliveFor = at - (waves[unit.wave]?.start ?? 0);
    }
  };

  for (const event of events) {
    if (event.kind === "ability") {
      cast(event.by, event.at);
    } else if (event.kind === "control") {
      controls.set(event.key, { since: event.at, unit: event.to });
    } else if (event.kind === "control-end") {
      release(event.key, event.at);
    } else if (event.kind === "death") {
      fall(event.unit, event.at);
    }
  }
  for (const key of controls.keys()) {
    release(key, duration);
  }
  return kills;
};

export const replayStats = (timeline: Timeline): ReplayStats => {
  const { health, units } = timeline;
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const counters = startCounters(timeline);
  const squadOf = (id: number | null): Counter | undefined => {
    const unit = id === null ? undefined : unitById.get(id);
    return unit === undefined ? undefined : counters.get(squadKey(unit));
  };
  const matchups = countHealth(health, squadOf);

  const kills = countEvents(timeline, squadOf);
  const sides = new Map(units.map((unit) => [unit.id, sideOf(unit)]));
  return {
    kills,
    matchups,
    series: seriesOf(timeline, sides),
    squads: [...counters.values()]
      .map(({ living: _living, sources, targets, ...stats }) => ({
        ...stats,
        sources: [...sources]
          .map(([ability, sums]) => ({
            ability: ability === "" ? "?" : ability,
            ...sums,
          }))
          .filter(({ dealt, healed }) => dealt > 0 || healed > 0)
          .toSorted((left, right) => right.dealt - left.dealt),
        targets: targets.size,
      }))
      .toSorted((left, right) => right.dealt - left.dealt),
  };
};
