import type {
  BattleReplay,
  ControlEffect,
  ReplayEvent,
  ReplayUnit,
} from "@hoh-tools/gamedata/proto/battle-replay";

/** A recording as one timeline: who is where, and how they are, at any moment of it. */

/** An event at its time in the whole battle, in milliseconds. */
export type TimelineEvent = ReplayEvent & { wave: number };

/** A change of somebody's health. */
export interface HealthChange {
  /** Null for a basic attack, or what can't be told. */
  ability: string | null;
  at: number;
  /** Negative for damage. */
  change: number;
  from: number | null;
  isBasic: boolean;
  isCrit: boolean;
  isDodge: boolean;
  to: number;
}

/**
 * Which entries change health. The game may log the damage of an attack once more as an effect:
 * what is right is found out with the totals the game counted itself.
 */
export type HealthSource = "attacks" | "both" | "effects";

export interface Timeline {
  duration: number;
  events: readonly TimelineEvent[];
  health: readonly HealthChange[];
  /** How far the counted damage is from the game's own count, as a share; null without one. */
  mismatch: number | null;
  units: readonly ReplayUnit[];
  waves: readonly { end: number; start: number }[];
}

/** A recording is told from the attacker's side: for a defender, both sides trade places. */
export const fromDefense = (replay: BattleReplay): BattleReplay => ({
  ...replay,
  isWin: !replay.isWin,
  totals:
    replay.totals === null
      ? null
      : {
          enemies: replay.totals.own,
          enemyHealth: replay.totals.ownHealth,
          own: replay.totals.enemies,
          ownHealth: replay.totals.enemyHealth,
        },
  units: replay.units.map((unit) => ({ ...unit, isOwn: !unit.isOwn })),
});

const SOURCES: readonly HealthSource[] = ["both", "attacks", "effects"];

const toHealthChange = (event: TimelineEvent): HealthChange | null => {
  if (event.kind === "attack") {
    const { amount, at, from, isCrit, isDodge, to } = event;
    return {
      ability: null,
      at,
      change: -amount,
      from,
      isBasic: true,
      isCrit,
      isDodge,
      to,
    };
  }
  if (event.kind === "health") {
    const { ability, at, change, from, isCrit, isDodge, to } = event;
    return { ability, at, change, from, isBasic: false, isCrit, isDodge, to };
  }
  return null;
};

const changesOf = (
  changes: readonly HealthChange[],
  source: HealthSource
): readonly HealthChange[] => {
  if (source === "both") {
    return changes;
  }
  // Healing is only ever an effect.
  return changes.filter(
    ({ change, isBasic }) =>
      isBasic === (source === "attacks") || (!isBasic && change > 0)
  );
};

const damageIn = (changes: readonly HealthChange[]): number =>
  changes.reduce((sum, { change }) => sum + Math.max(0, -change), 0);

/** All damage of both sides, as the game counted it; null when it didn't. */
const countedDamage = ({ totals }: BattleReplay): number | null => {
  if (totals === null) {
    return null;
  }
  let sum = 0;
  for (const { hero, support } of [...totals.own, ...totals.enemies]) {
    for (const unit of [hero, support]) {
      const spawned = unit?.spawned ?? [];
      for (const { dealt } of unit === null ? [] : [unit, ...spawned]) {
        sum += dealt;
      }
    }
  }
  return sum === 0 ? null : sum;
};

/** The reading whose damage is closest to what the game counted. */
const pickHealth = (
  changes: readonly HealthChange[],
  counted: number | null
): { health: readonly HealthChange[]; mismatch: number | null } => {
  if (counted === null) {
    return { health: changes, mismatch: null };
  }
  const [best] = SOURCES.map((source) => {
    const health = changesOf(changes, source);
    return { health, mismatch: Math.abs(damageIn(health) / counted - 1) };
  }).toSorted((left, right) => left.mismatch - right.mismatch);
  return best ?? { health: changes, mismatch: null };
};

export const createTimeline = (replay: BattleReplay): Timeline => {
  const waves: { end: number; start: number }[] = [];
  const events: TimelineEvent[] = [];
  let start = 0;
  for (const [
    index,
    { duration, events: ownEvents },
  ] of replay.waves.entries()) {
    waves.push({ end: start + duration, start });
    for (const event of ownEvents) {
      events.push({ ...event, at: start + event.at, wave: index });
    }
    start += duration;
  }
  const changes = events.flatMap((event) => toHealthChange(event) ?? []);
  return {
    duration: start,
    events,
    ...pickHealth(changes, countedDamage(replay)),
    units: replay.units,
    waves,
  };
};

/** The wave that is being fought at a moment. */
export const waveAt = ({ waves }: Timeline, at: number): number => {
  const index = waves.findIndex(({ end }) => at < end);
  return index === -1 ? Math.max(0, waves.length - 1) : index;
};

export interface UnitState {
  control: ReadonlySet<ControlEffect>;
  /** Null when nobody knows, as for who is summoned. */
  health: number | null;
  isAlive: boolean;
  statuses: ReadonlySet<string>;
}

/** The index of the first entry that is later than a moment, in a list in order. */
const firstAfter = (entries: readonly { at: number }[], at: number): number => {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const entry = entries[middle];
    if (entry !== undefined && entry.at <= at) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
};

interface MutableState {
  /** Running control effects by key, with who has them. */
  control: Map<string, { effect: ControlEffect; unit: number }>;
  dead: Set<number>;
  health: Map<number, number>;
  statuses: Map<number, Set<string>>;
}

const copyOf = ({
  control,
  dead,
  health,
  statuses,
}: MutableState): MutableState => ({
  control: new Map(control),
  dead: new Set(dead),
  health: new Map(health),
  statuses: new Map(
    [...statuses].map(([unit, entries]) => [unit, new Set(entries)])
  ),
});

/** A state is kept every so many steps, so that going back doesn't start over. */
const STEPS_PER_CHECKPOINT = 256;

/**
 * Answers how everybody is at any moment. Playing on only adds what is new; going back starts
 * from the last state that was kept before.
 */
export const createStateReader = (
  timeline: Timeline
): ((at: number) => ReadonlyMap<number, UnitState>) => {
  const maxHealth = new Map(
    timeline.units.map(({ id, maxHealth: max }) => [id, max])
  );
  /** Both kinds of entries as steps, in order; at the same time, health changes first. */
  const steps: ({ at: number } & (
    | { change: HealthChange; event?: undefined }
    | { change?: undefined; event: TimelineEvent }
  ))[] = [
    ...timeline.health.map((change) => ({ at: change.at, change })),
    ...timeline.events
      .filter(({ kind }) => kind !== "attack" && kind !== "health")
      .map((event) => ({ at: event.at, event })),
  ].toSorted((left, right) => left.at - right.at);

  const first: MutableState = {
    control: new Map(),
    dead: new Set(),
    health: new Map(
      timeline.units.flatMap(({ id, maxHealth: max }) =>
        max === null ? [] : [[id, max] as const]
      )
    ),
    statuses: new Map(),
  };
  const checkpoints: MutableState[] = [copyOf(first)];
  let current = first;
  /** How many steps `current` has taken. */
  let taken = 0;

  const take = (step: (typeof steps)[number]): void => {
    if (step.change !== undefined) {
      const { change, to } = step.change;
      const before = current.health.get(to);
      if (before !== undefined) {
        const max = maxHealth.get(to) ?? Number.POSITIVE_INFINITY;
        current.health.set(to, Math.min(max, Math.max(0, before + change)));
      }
      return;
    }
    const { event } = step;
    if (event.kind === "death") {
      current.dead.add(event.unit);
      current.health.set(event.unit, 0);
    } else if (event.kind === "control") {
      current.control.set(event.key, { effect: event.effect, unit: event.to });
    } else if (event.kind === "control-end") {
      current.control.delete(event.key);
    } else if (event.kind === "status") {
      const statuses = current.statuses.get(event.unit) ?? new Set();
      if (event.isOn) {
        statuses.add(event.status);
      } else {
        statuses.delete(event.status);
      }
      current.statuses.set(event.unit, statuses);
    }
  };

  const goTo = (target: number): void => {
    if (target < taken) {
      const index = Math.floor(target / STEPS_PER_CHECKPOINT);
      current = copyOf(checkpoints[index] ?? first);
      taken = index * STEPS_PER_CHECKPOINT;
    }
    while (taken < target) {
      const step = steps[taken];
      if (step === undefined) {
        return;
      }
      take(step);
      taken += 1;
      const index = taken / STEPS_PER_CHECKPOINT;
      if (Number.isInteger(index) && checkpoints[index] === undefined) {
        checkpoints[index] = copyOf(current);
      }
    }
  };

  return (at) => {
    goTo(firstAfter(steps, at));
    const control = new Map<number, Set<ControlEffect>>();
    for (const { effect, unit } of current.control.values()) {
      control.set(unit, (control.get(unit) ?? new Set()).add(effect));
    }
    return new Map(
      timeline.units.map(({ id }) => [
        id,
        {
          control: control.get(id) ?? new Set(),
          health: current.health.get(id) ?? null,
          isAlive: !current.dead.has(id),
          statuses: new Set(current.statuses.get(id)),
        },
      ])
    );
  };
};

export interface Place {
  x: number;
  y: number;
}

/** Where everybody is at a moment: between two frames, on the straight line from one to the next. */
export const placesAt = (
  { waves }: BattleReplay,
  timeline: Timeline,
  at: number
): Map<number, Place> => {
  const index = waveAt(timeline, at);
  const frames = waves[index]?.frames ?? [];
  const inWave = at - (timeline.waves[index]?.start ?? 0);
  const next = firstAfter(frames, inWave);
  const before = frames[Math.max(0, next - 1)];
  const after = frames[next];
  const places = new Map<number, Place>();
  if (before === undefined) {
    return places;
  }
  const targets = new Map(after?.places.map(([id, x, y]) => [id, { x, y }]));
  const share =
    after === undefined || after.at === before.at
      ? 0
      : Math.max(0, (inWave - before.at) / (after.at - before.at));
  for (const [id, x, y] of before.places) {
    const target = targets.get(id) ?? { x, y };
    places.set(id, {
      x: x + (target.x - x) * share,
      y: y + (target.y - y) * share,
    });
  }
  return places;
};

/** The part of the battlefield that is used, with everybody in it. */
export const boundsOf = ({
  waves,
}: BattleReplay): { height: number; width: number; x: number; y: number } => {
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const { frames } of waves) {
    for (const { places } of frames) {
      for (const [, x, y] of places) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return left > right
    ? { height: 1, width: 1, x: 0, y: 0 }
    : {
        height: Math.max(1, bottom - top),
        width: Math.max(1, right - left),
        x: left,
        y: top,
      };
};
