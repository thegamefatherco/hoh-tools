import { fixedPoint, readResultTotals } from "./battle-events.ts";
import type { BattlePlayer, BattleTotals } from "./battle-types.ts";
import { readCalls, readWrapped } from "./equipment-events.ts";
import type { GameCall } from "./equipment-events.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import type { UnitSpawnDataDTO } from "./generated/ts/hero_abilities.ts";
import type {
  BattleConfigDTO,
  BattleConfigDTO_SquadSpawnData,
  BattleResultUnitStats,
} from "./generated/ts/hero_battle_config.ts";
import { HeroBattleEndLogEntry_BattleEndTypeDTO } from "./generated/ts/hero_battle_log.ts";
import type {
  HeroBattleLogEntry,
  HeroEffectLogEntry,
  HeroEffectLogEntry_StatChange,
} from "./generated/ts/hero_battle_log.ts";
import {
  BattleReplayDTO,
  BattleReplayRequest,
} from "./generated/ts/hero_battle_replay.ts";
import type {
  BattleParticipantSnapshotDTO,
  BattleReplayWaveDTO,
} from "./generated/ts/hero_battle_replay.ts";
import { hexOf, shortId } from "./ids.ts";

/** The game's own recording of a battle: where everybody was, and everything that happened. */

const REPLAY_PATH = "/game/battle/replay";
/** The only format this version, and the game's own player, can read. */
const FORMAT_VERSION = 1;
const HEALTH = "unit_stat.HitPoints";
const MAX_HEALTH = "unit_stat.MaxHitPoints";

/** Somebody on the battlefield: a hero, or one soldier. */
export interface ReplayUnit {
  /** Its id within the battle. */
  id: number;
  isHero: boolean;
  isOwn: boolean;
  /** Null when the recording doesn't tell, as for who is summoned. */
  maxHealth: number | null;
  slot: number;
  /** "Hatshepsut". */
  unitId: string;
  /** The wave it comes with; the player's own are there from the first. */
  wave: number;
}

/** Effects that take control of a unit away from who it belongs to. */
export type ControlEffect =
  | "charm"
  | "freeze"
  | "mind_control"
  | "stun"
  | "taunt";

/** Something that happened, in milliseconds since its wave began. */
export type ReplayEvent = { at: number } & (
  | {
      amount: number;
      from: number | null;
      isCrit: boolean;
      isDodge: boolean;
      kind: "attack";
      to: number;
    }
  | {
      /** The ability behind it, or null when it can't be told. */
      ability: string | null;
      /** Negative for damage, positive for healing. */
      change: number;
      from: number | null;
      isCrit: boolean;
      isDodge: boolean;
      kind: "health";
      to: number;
    }
  | { ability: string; by: number | null; isManual: boolean; kind: "ability" }
  | {
      effect: ControlEffect;
      /** Pairs it with its "control-end". */
      key: string;
      kind: "control";
      to: number;
    }
  | { key: string; kind: "control-end" }
  | { isOn: boolean; kind: "status"; status: string; unit: number }
  | { kind: "death"; unit: number }
  | { isTimeUp: boolean; kind: "end" }
);

/** Where everybody was at one moment: `[unit id, x, y]`. */
export interface ReplayFrame {
  at: number;
  places: [id: number, x: number, y: number][];
}

export interface ReplayWave {
  /** Milliseconds. */
  duration: number;
  /** In order. */
  events: ReplayEvent[];
  /** In order. */
  frames: ReplayFrame[];
}

export interface BattleReplay {
  attacker: BattlePlayer | null;
  defender: BattlePlayer | null;
  isWin: boolean;
  /** What the game counted, to check what is counted from the events. */
  totals: BattleTotals | null;
  units: ReplayUnit[];
  waves: ReplayWave[];
}

/** A replay this version can't read. */
export class UnknownReplayFormatError extends Error {
  constructor(version: number) {
    super(`Replays of format ${version} can't be read yet`);
    this.name = "UnknownReplayFormatError";
  }
}

/** The recording in a captured response (base64), undecoded: it is stored as the game sent it. */
export const findReplay = (
  base64: string,
  call: GameCall
): { battleId: string; replay: Uint8Array } | null => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return null;
  }
  for (const { answer, isDone, pathname, request } of readCalls(
    call,
    wrapped
  )) {
    if (
      isDone &&
      pathname === REPLAY_PATH &&
      request !== undefined &&
      answer?.response !== undefined &&
      Any.contains(answer.response, BattleReplayDTO)
    ) {
      const { battle_id } = BattleReplayRequest.fromBinary(request);
      return {
        battleId: hexOf(battle_id),
        replay: answer.response.value,
      };
    }
  }
  return null;
};

const playerOf = (
  snapshot: BattleParticipantSnapshotDTO | undefined
): BattlePlayer | null =>
  snapshot === undefined
    ? null
    : {
        ...(snapshot.alliance_name !== "" && {
          alliance: snapshot.alliance_name,
        }),
        id: String(snapshot.player_id),
        name: snapshot.name,
        power: Number(snapshot.battle_power),
      };

const maxHealthOf = (spawn: UnitSpawnDataDTO | undefined): number | null => {
  const value = spawn?.stat_values[MAX_HEALTH] ?? spawn?.stat_values[HEALTH];
  return value === undefined ? null : fixedPoint(value);
};

const readUnits = (
  config: BattleConfigDTO | undefined,
  own: readonly BattleResultUnitStats[],
  enemies: readonly BattleResultUnitStats[]
): ReplayUnit[] => {
  const spawnOf = (
    squads: readonly BattleConfigDTO_SquadSpawnData[] | undefined,
    { battlefield_slot, definition_id, is_hero }: BattleResultUnitStats
  ): UnitSpawnDataDTO | undefined => {
    const spawns = (squads ?? [])
      .filter(({ spawn_point_id }) => spawn_point_id === battlefield_slot)
      .map(({ hero, support }) => (is_hero ? hero : support));
    return spawns.find((spawn) => spawn?.definition_id === definition_id);
  };
  const toUnit = (
    stats: BattleResultUnitStats,
    isOwn: boolean
  ): ReplayUnit => ({
    id: stats.battle_unit_id,
    isHero: stats.is_hero,
    isOwn,
    maxHealth: maxHealthOf(
      spawnOf(
        isOwn ? config?.player_squads : config?.waves[stats.wave]?.enemy_squads,
        stats
      )
    ),
    slot: stats.battlefield_slot,
    unitId: shortId(stats.definition_id),
    wave: isOwn ? 0 : stats.wave,
  });
  return [
    ...own.map((stats) => toUnit(stats, true)),
    ...enemies.map((stats) => toUnit(stats, false)),
  ];
};

const CONTROL_EFFECTS: readonly string[] = [
  "charm",
  "freeze",
  "mind_control",
  "stun",
  "taunt",
] satisfies ControlEffect[];
const isControl = (effect: string | undefined): effect is ControlEffect =>
  effect !== undefined && CONTROL_EFFECTS.includes(effect);

/** The change of a stat an effect makes, for all it makes it on. */
const statChangeOf = ({
  effect,
}: HeroEffectLogEntry): {
  change: HeroEffectLogEntry_StatChange;
  times: number;
} | null => {
  if (effect.oneofKind === "stat_change") {
    return { change: effect.stat_change, times: 1 };
  }
  if (effect.oneofKind === "unit_count_stat_change") {
    const { stat_change, unit_count } = effect.unit_count_stat_change;
    return stat_change === undefined
      ? null
      : { change: stat_change, times: unit_count };
  }
  return null;
};

/** Reads the log of one wave; effects can go back to abilities of an earlier one. */
const createLogReader = (): ((entry: HeroBattleLogEntry) => ReplayEvent[]) => {
  /** The abilities behind what has an id: themselves, and the effects they had. */
  const abilities = new Map<number, string>();
  const effects = new Map<number, string>();

  const abilityOf = (effect: HeroEffectLogEntry): string | null =>
    abilities.get(effect.effect_parent_id) ??
    effects.get(effect.effect_parent_id) ??
    effects.get(effect.origin_effect_id) ??
    null;

  const readEffect = (at: number, entry: HeroEffectLogEntry): ReplayEvent[] => {
    const ability = abilityOf(entry);
    if (ability !== null) {
      effects.set(entry.effect_id, ability);
    }
    const to = entry.target_unit?.unit_id_in_battle;
    if (to === undefined) {
      return [];
    }
    const { oneofKind } = entry.effect;
    if (isControl(oneofKind)) {
      const key = `${entry.effect_id}:${entry.effect_target_index}`;
      return [{ at, effect: oneofKind, key, kind: "control", to }];
    }
    const stat = statChangeOf(entry);
    return stat?.change.stat_definition_id === HEALTH
      ? [
          {
            ability,
            at,
            change: stat.change.change * stat.times,
            from: entry.origin_unit?.unit_id_in_battle ?? null,
            isCrit: stat.change.crit,
            isDodge: stat.change.dodge,
            kind: "health",
            to,
          },
        ]
      : [];
  };

  return ({ log, millis_since_wave_start }) => {
    const at = Number(millis_since_wave_start);
    switch (log.oneofKind) {
      case "attack": {
        const { attacker, targets } = log.attack;
        return targets.flatMap(
          ({ crit, damage_dealt, dodge, target }): ReplayEvent[] =>
            target === undefined
              ? []
              : [
                  {
                    amount: damage_dealt,
                    at,
                    from: attacker?.unit_id_in_battle ?? null,
                    isCrit: crit,
                    isDodge: dodge,
                    kind: "attack",
                    to: target.unit_id_in_battle,
                  },
                ]
        );
      }
      case "ability": {
        const { ability_definition_id, ability_id, trigger, trigger_unit } =
          log.ability;
        const ability = shortId(ability_definition_id);
        abilities.set(ability_id, ability);
        return [
          {
            ability,
            at,
            by: trigger_unit?.unit_id_in_battle ?? null,
            isManual: trigger !== 0,
            kind: "ability",
          },
        ];
      }
      case "effect": {
        return readEffect(at, log.effect);
      }
      case "effect_end": {
        const { effect_id, effect_target_index } = log.effect_end;
        return [
          {
            at,
            key: `${effect_id}:${effect_target_index}`,
            kind: "control-end",
          },
        ];
      }
      case "cleanse": {
        const { removed_effect_id, removed_effect_target_index } = log.cleanse;
        return [
          {
            at,
            key: `${removed_effect_id}:${removed_effect_target_index}`,
            kind: "control-end",
          },
        ];
      }
      case "status_effect": {
        const { added, stack_group, unit_id_in_battle } = log.status_effect;
        return [
          {
            at,
            isOn: added,
            kind: "status",
            status: shortId(stack_group),
            unit: unit_id_in_battle,
          },
        ];
      }
      case "unit_death": {
        return [{ at, kind: "death", unit: log.unit_death.unit_id_in_battle }];
      }
      case "battle_end": {
        return [
          {
            at,
            isTimeUp:
              log.battle_end.type ===
              HeroBattleEndLogEntry_BattleEndTypeDTO.ByTime,
            kind: "end",
          },
        ];
      }
      default: {
        // What is only drawn, and what this version doesn't know.
        return [];
      }
    }
  };
};

const readWave = (
  { event_log, keyframes }: BattleReplayWaveDTO,
  readEntry: (entry: HeroBattleLogEntry) => ReplayEvent[]
): ReplayWave => {
  const events = (event_log?.logs ?? []).flatMap(readEntry);
  const frames = keyframes.map(
    ({ millis_since_wave_start, units }): ReplayFrame => ({
      at: Number(millis_since_wave_start),
      places: units.map(({ unit_id_in_battle, x, y }) => [
        unit_id_in_battle,
        x,
        y,
      ]),
    })
  );
  // Both come in order; equal times keep the order they were sent in.
  events.sort((left, right) => left.at - right.at);
  frames.sort((left, right) => left.at - right.at);
  return {
    duration: Math.max(0, events.at(-1)?.at ?? 0, frames.at(-1)?.at ?? 0),
    events,
    frames,
  };
};

/** Decodes a stored recording. Throws `UnknownReplayFormatError` for a newer format. */
export const readReplay = (recording: Uint8Array): BattleReplay => {
  const replay = BattleReplayDTO.fromBinary(recording);
  if (replay.format_version !== FORMAT_VERSION) {
    throw new UnknownReplayFormatError(replay.format_version);
  }
  const { config, result } = replay;
  const readEntry = createLogReader();
  return {
    attacker: playerOf(replay.attacker_snapshot),
    defender: playerOf(replay.defender_snapshot),
    isWin: result?.is_win ?? false,
    totals: readResultTotals(result),
    units: readUnits(
      config,
      result?.player_unit_stats ?? [],
      result?.enemy_unit_stats ?? []
    ),
    waves: replay.waves
      .toSorted((left, right) => left.wave_index - right.wave_index)
      .map((wave) => readWave(wave, readEntry)),
  };
};
