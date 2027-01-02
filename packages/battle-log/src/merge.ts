import type { KnownPlayers } from "@hoh-tools/gamedata/proto/battle-events";
import type { BattleReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import type {
  BattleEvent,
  BattlePlayer,
  BattleSquad,
  PastBattle,
} from "@hoh-tools/gamedata/proto/battle-types";

import { modeOf } from "./modes.ts";
import { detailOf } from "./record.ts";
import type {
  BattleDetails,
  BattleRecord,
  BattleStyle,
  BattleSummary,
  WaveRecord,
} from "./record.ts";

/** Joins what different game calls say about one battle. Everything goes by the battle's id. */

/** Who is who on one server. */
export interface Players {
  /** The ids of the player's own alliance. */
  allies: readonly string[];
  /** By player id, for the logs that only have ids. */
  names: Readonly<Record<string, string>>;
  /** The player's own id, when it is known. */
  ownId: string | null;
}

export const NO_PLAYERS: Players = { allies: [], names: {}, ownId: null };

export interface MergeContext {
  /** When the call was made. */
  now: number;
  players: Players;
  server: string;
}

/** The players after a response that names some. */
export const withPlayers = (
  players: Players,
  { alliances, names, ownId }: KnownPlayers
): Players => {
  const own = ownId ?? players.ownId;
  const allies = alliances.find((ids) => own !== null && ids.includes(own));
  return {
    allies: allies ?? players.allies,
    names: { ...players.names, ...names },
    ownId: own,
  };
};

/** An event about one battle; the game's logs list many. */
export type SingleBattleEvent = Exclude<BattleEvent, { kind: "past" }>;

const MS_PER_SECOND = 1000;
/** Nobody fights twice as fast as the game plays: then it was computed. */
const RESOLVED_SHARE = 0.5;

const emptyRecord = (
  id: string,
  { now, server }: MergeContext
): BattleRecord => ({
  details: { id, inputs: [], own: [], totals: null, waves: [] },
  summary: {
    at: now,
    detail: "none",
    enemyHeroes: [],
    id,
    location: { type: "" },
    mode: "other",
    ownHeroes: [],
    result: null,
    server,
    side: null,
    stars: 0,
  },
});

/** Heroes, or the soldiers of squads without one, each once. */
const heroesOf = (squads: readonly BattleSquad[]): string[] => [
  ...new Set(
    squads.flatMap(({ hero, support }) => hero?.id ?? support?.id ?? [])
  ),
];

/** The record with what follows from its details. */
const settle = (
  summary: BattleSummary,
  details: BattleDetails
): BattleRecord => {
  const enemies = details.waves.flatMap((wave) => wave.enemies);
  return {
    details,
    summary: {
      ...summary,
      detail: detailOf(details),
      enemyHeroes:
        enemies.length === 0 ? summary.enemyHeroes : heroesOf(enemies),
      mode: modeOf(summary.location),
      ownHeroes:
        details.own.length === 0 ? summary.ownHeroes : heroesOf(details.own),
    },
  };
};

const styleOf = (
  startedAt: number,
  { clock, isAuto, speed }: Extract<BattleEvent, { kind: "wave" }>,
  now: number
): BattleStyle => {
  const seconds = (now - startedAt) / MS_PER_SECOND;
  if (seconds < (clock / Math.max(1, speed)) * RESOLVED_SHARE) {
    return "resolved";
  }
  return isAuto ? "auto" : "played";
};

/** The waves with the running one ended, and the next one begun. */
const endWave = (
  waves: readonly WaveRecord[],
  { clock, left, nextEnemies, result }: Extract<BattleEvent, { kind: "wave" }>
): WaveRecord[] => {
  const running = waves.findIndex((wave) => wave.left === null);
  // None when the extension missed the start.
  const before = running === -1 ? waves : waves.slice(0, running);
  const enemies = waves[running]?.enemies ?? [];
  return [
    ...before,
    { clock, enemies, left },
    ...(result === "active" && nextEnemies.length > 0
      ? [{ clock: null, enemies: nextEnemies, left: null }]
      : []),
  ];
};

/** What a battle the player fights is after one of its calls. */
export const applyBattleEvent = (
  record: BattleRecord | undefined,
  event: SingleBattleEvent,
  context: MergeContext
): BattleRecord => {
  const { details, summary } = record ?? emptyRecord(event.battleId, context);
  if (event.kind === "totals") {
    return settle(summary, { ...details, totals: event.totals });
  }
  const location = event.location ?? summary.location;
  const known: BattleSummary = {
    ...summary,
    location,
    ...(location.opponent !== undefined && { opponent: location.opponent }),
    result: event.result,
    side: "attack",
    stars: event.stars,
  };
  if (event.kind === "start") {
    return settle(
      { ...known, at: context.now },
      {
        ...details,
        own: event.own,
        waves: [{ clock: null, enemies: event.enemies, left: null }],
      }
    );
  }
  const isOver = event.result !== "active";
  return settle(
    {
      ...known,
      duration: event.fought,
      ...(isOver &&
        record !== undefined && {
          style: styleOf(summary.at, event, context.now),
        }),
    },
    {
      ...details,
      inputs: event.inputs.length === 0 ? details.inputs : event.inputs,
      totals: event.totals ?? details.totals,
      waves: endWave(details.waves, event),
    }
  );
};

const named = (
  player: BattlePlayer | undefined,
  names: Players["names"]
): BattlePlayer | undefined =>
  player === undefined || player.name !== ""
    ? player
    : { ...player, name: names[player.id] ?? "" };

/** Who of an attacker and a defender is on the player's side. */
const sidesOf = (
  attacker: BattlePlayer | undefined,
  defender: BattlePlayer | undefined,
  { players: { allies, names, ownId } }: MergeContext
): Pick<BattleSummary, "ally" | "opponent" | "side"> => {
  // Allies fight for the player's side too.
  const isOurs = (player: BattlePlayer | undefined): boolean =>
    player !== undefined && (player.id === ownId || allies.includes(player.id));
  const isDefense = !isOurs(attacker) && isOurs(defender);
  const isKnown = isDefense || isOurs(attacker);
  const known = isDefense ? "defense" : "attack";
  const ours = named(isDefense ? defender : attacker, names);
  const opponent = named(isDefense ? attacker : defender, names);
  const isAlly = isKnown && ours !== undefined && ours.id !== ownId;
  return {
    ...(isAlly && { ally: ours }),
    ...(opponent !== undefined && { opponent }),
    side: isKnown ? known : null,
  };
};

/** What a battle is after one of the game's logs listed it. */
export const applyPastBattle = (
  record: BattleRecord | undefined,
  battle: PastBattle,
  context: MergeContext
): BattleRecord => {
  const { details, summary } = record ?? emptyRecord(battle.battleId, context);
  const points = battle.points === undefined ? {} : { points: battle.points };
  const hasFought = details.waves.some(({ left }) => left !== null);
  if (record !== undefined && hasFought) {
    // What was seen during the battle tells more than the log does.
    return { details, summary: { ...summary, ...points } };
  }
  return settle(
    {
      ...summary,
      ...sidesOf(battle.attacker, battle.defender, context),
      ...points,
      at: battle.at,
      location: { ...summary.location, ...battle.location },
      result: battle.result ?? summary.result,
    },
    {
      ...details,
      own: battle.own.length === 0 ? details.own : battle.own,
      waves:
        battle.enemies.length === 0
          ? details.waves
          : [{ clock: null, enemies: battle.enemies, left: null }],
    }
  );
};

const replayHeroes = (
  { units }: BattleReplay,
  isAttacker: boolean
): string[] => {
  const side = units.filter(({ isOwn }) => isOwn === isAttacker);
  const heroes = side.filter(({ isHero }) => isHero);
  return [
    ...new Set(
      (heroes.length === 0 ? side : heroes).map((unit) => unit.unitId)
    ),
  ];
};

/** What a battle is once its recording was watched in the game. */
export const applyReplay = (
  record: BattleRecord | undefined,
  battleId: string,
  recording: Uint8Array,
  /** Null when this version can't read it; a later one may. */
  replay: BattleReplay | null,
  context: MergeContext
): BattleRecord => {
  const { details, summary } = record ?? emptyRecord(battleId, context);
  const kept = { ...details, replay: recording };
  if (replay === null) {
    return settle(summary, kept);
  }
  const sides: Partial<ReturnType<typeof sidesOf>> =
    summary.side === null
      ? sidesOf(
          replay.attacker ?? undefined,
          replay.defender ?? undefined,
          context
        )
      : {};
  const side = sides.side ?? summary.side;
  const isDefense = side === "defense";
  const opponent = isDefense ? replay.attacker : replay.defender;
  const isWon = replay.isWin !== isDefense;
  const seconds =
    replay.waves.reduce((sum, { duration }) => sum + duration, 0) /
    MS_PER_SECOND;
  return settle(
    {
      ...summary,
      ...sides,
      duration: summary.duration ?? seconds,
      enemyHeroes: replayHeroes(replay, isDefense),
      // The recording knows more about them than the log: a name, an alliance, a power.
      ...(opponent !== null && { opponent }),
      ownHeroes: replayHeroes(replay, !isDefense),
      result: summary.result ?? (isWon ? "won" : "lost"),
    },
    kept
  );
};
