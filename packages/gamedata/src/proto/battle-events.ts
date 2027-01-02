import type {
  BattleBody,
  BattleEvent,
  BattleGear,
  BattleInput,
  BattleLocation,
  BattlePlayer,
  BattleResult,
  BattleSquad,
  BattleTotals,
  BattleUnit,
  PastBattle,
  SquadTotals,
  UnitTotals,
} from "./battle-types.ts";
import {
  collectPushes,
  collectResponses,
  readCalls,
  readWrapped,
} from "./equipment-events.ts";
import type { AnsweredCall, GameCall } from "./equipment-events.ts";
import type { AllianceInfoDTO } from "./generated/ts/alliance.ts";
import { AllianceMembersResponse } from "./generated/ts/alliance.ts";
import {
  CampaignMapBattleLocationDTO,
  HistoricBattleLocationDTO,
} from "./generated/ts/campaign.ts";
import { AllEquipmentUnitDataDTO } from "./generated/ts/equipment.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import {
  HeroBattleState,
  HeroBattleStatsResponse,
  HeroFinishWaveResponse,
  HeroStartBattleResponse,
} from "./generated/ts/hero_battle.ts";
import type {
  HeroBattleDataDTO,
  HeroBattleSquadDTO,
  HeroBattleStatsResponse_SquadStatsDTO,
  HeroBattleStatsResponse_UnitStatDTO,
  HeroBattleUnitDataDTO,
  HeroUnitDTO,
} from "./generated/ts/hero_battle.ts";
import { HeroFinishWaveRequest } from "./generated/ts/hero_battle_complete_wave.ts";
import type { BattleResultDTO } from "./generated/ts/hero_battle_config.ts";
import type { FixedPointDTO } from "./generated/ts/hero_shared.ts";
import { HeroTreasureHuntEncounterLocationDTO } from "./generated/ts/hero_treasure_hunt.ts";
import { PlayerDTO } from "./generated/ts/player.ts";
import type { PlayerInfoDTO } from "./generated/ts/player.ts";
import {
  PvpBattleHistoryRequest,
  PvpBattleHistoryResponse,
  PvpBattleLocationDataDTO,
  PvpRevengeBattleLocationDataDTO,
} from "./generated/ts/pvp.ts";
import { RelicUnitDataDTO } from "./generated/ts/relic.ts";
import {
  WoABattleLocationDTO,
  WoABattleLogRequest,
  WoABattleLogResponse,
  WoABattleLogTypeDTO,
} from "./generated/ts/woa.ts";
import { hexOf, shortId } from "./ids.ts";

/** What game calls say about battles: those the player fights, and the game's own logs. */

/** The game's fixed point numbers are 16.16. */
const FIXED_POINT_ONE = 65_536;
const HEALTH = "unit_stat.HitPoints";
const FOCUS = "unit_stat.Focus";
const COMPLETE_WAVE_PATH = "/game/battle/hero/complete-wave";
const PVP_HISTORY_PATH = "/game/pvp/get-battle-history";
const ATLANTIS_LOG_PATH = "/game/woa/battle-log";

const RESULTS: Readonly<Record<HeroBattleState, BattleResult>> = {
  [HeroBattleState.HeroBattleState_ACTIVE]: "active",
  [HeroBattleState.HeroBattleState_WON]: "won",
  [HeroBattleState.HeroBattleState_LOST]: "lost",
};

export const fixedPoint = (value: FixedPointDTO | undefined): number =>
  Number(value?.raw_value ?? 0n) / FIXED_POINT_ONE;

const typeNameOf = ({ type_url }: Any): string =>
  type_url.slice(type_url.lastIndexOf("/") + 1);

const playerOf = (
  player: PlayerInfoDTO | undefined,
  alliance?: AllianceInfoDTO
): BattlePlayer | undefined =>
  player === undefined
    ? undefined
    : {
        ...(alliance !== undefined && { alliance: alliance.name }),
        id: String(player.id),
        name: player.name,
      };

const readLocation = (location: Any | undefined): BattleLocation | null => {
  if (location === undefined) {
    return null;
  }
  const type = typeNameOf(location);
  for (const message of [
    CampaignMapBattleLocationDTO,
    HistoricBattleLocationDTO,
  ]) {
    if (Any.contains(location, message)) {
      const place = Any.unpack(location, message);
      return {
        difficulty: shortId(place.difficulty_definition_id),
        encounter: shortId(place.encounter_definition_id),
        type,
      };
    }
  }
  if (Any.contains(location, HeroTreasureHuntEncounterLocationDTO)) {
    const { difficulty, encounter, event_id, stage } = Any.unpack(
      location,
      HeroTreasureHuntEncounterLocationDTO
    );
    return {
      eventId: String(event_id),
      hunt: { encounter, stage, tier: difficulty },
      type,
    };
  }
  if (Any.contains(location, PvpBattleLocationDataDTO)) {
    const pvp = Any.unpack(location, PvpBattleLocationDataDTO);
    const opponent = playerOf(pvp.player, pvp.alliance);
    return {
      eventId: String(pvp.event_id),
      ...(opponent !== undefined && { opponent }),
      pvp: shortId(pvp.pvp_event_component_id),
      stage: pvp.stage,
      type,
    };
  }
  if (Any.contains(location, PvpRevengeBattleLocationDataDTO)) {
    const revenge = Any.unpack(location, PvpRevengeBattleLocationDataDTO);
    return {
      eventId: String(revenge.event_id),
      pvp: shortId(revenge.pvp_event_component_id),
      stage: revenge.stage,
      type,
    };
  }
  if (Any.contains(location, WoABattleLocationDTO)) {
    const { event_id, poi_index } = Any.unpack(location, WoABattleLocationDTO);
    return { eventId: String(event_id), poi: poi_index, type };
  }
  // A mode this version doesn't know in detail is still a battle.
  return { type };
};

/** The location of a battle with what was fought there. */
const readPlace = (
  data: HeroBattleDataDTO | undefined
): BattleLocation | null => {
  const location = readLocation(data?.location);
  return location === null || data === undefined
    ? null
    : { ...location, battlefield: shortId(data.battlefield_definition_id) };
};

const readBody = ({
  id_in_battle,
  stats,
}: HeroBattleUnitDataDTO): BattleBody => ({
  focus: fixedPoint(stats[FOCUS]),
  health: fixedPoint(stats[HEALTH]),
  id: id_in_battle,
});

const readGear = (data: Any): BattleGear[] =>
  Any.unpack(data, AllEquipmentUnitDataDTO).all_equipment.map((item) => ({
    level: item.level,
    main: shortId(item.main_attribute?.unit_stat_attribute_definition_id ?? ""),
    rarity: Number(shortId(item.equipment_rarity_definition_id)),
    set: shortId(item.equipment_set_definition_id),
    slot: shortId(item.equipment_slot_type_definition_id),
  }));

const readUnit = (
  unit: HeroUnitDTO | undefined,
  bodies: readonly HeroBattleUnitDataDTO[]
): BattleUnit | null => {
  // The game sends an empty hero for squads without one.
  if (unit === undefined || unit.definition_id === "") {
    return null;
  }
  const relic = unit.domain_data.find((data) =>
    Any.contains(data, RelicUnitDataDTO)
  );
  const worn = relic === undefined ? null : Any.unpack(relic, RelicUnitDataDTO);
  return {
    abilities: unit.ability_definition_ids.map(shortId),
    ascension: unit.ascension_level,
    awakening: unit.awakening_level,
    bodies: bodies.map(readBody),
    gear: unit.domain_data
      .filter((data) => Any.contains(data, AllEquipmentUnitDataDTO))
      .flatMap(readGear),
    id: shortId(unit.definition_id),
    level: unit.level,
    ...(worn !== null && {
      relic: { id: shortId(worn.relic_definition_id), level: worn.level },
    }),
  };
};

export const readSquad = ({
  battlefield_slot,
  hero_unit,
  supporting_unit,
}: HeroBattleSquadDTO): BattleSquad => ({
  hero: readUnit(
    hero_unit?.unit,
    hero_unit?.unit_data === undefined ? [] : [hero_unit.unit_data]
  ),
  slot: battlefield_slot,
  support: readUnit(supporting_unit?.unit, supporting_unit?.unit_data ?? []),
});

const readUnitTotals = (
  stats: HeroBattleStatsResponse_UnitStatDTO | undefined
): UnitTotals | null =>
  stats === undefined || stats.unit_definition_id === ""
    ? null
    : {
        abilities: Object.fromEntries(
          Object.entries(stats.abilities_used).map(([id, count]) => [
            shortId(id),
            count,
          ])
        ),
        dealt: stats.damage_dealt,
        healed: stats.healed,
        id: shortId(stats.unit_definition_id),
        spawned: stats.spawned_units.flatMap(
          (spawned) => readUnitTotals(spawned) ?? []
        ),
        taken: stats.damage_taken,
      };

const readSquadTotals = ({
  hero_stats,
  support_unit_stats,
}: HeroBattleStatsResponse_SquadStatsDTO): SquadTotals => ({
  hero: readUnitTotals(hero_stats),
  support: readUnitTotals(support_unit_stats),
});

/** The totals of a battle's end, as the game's client or its replay counted them. */
export const readResultTotals = (
  result: BattleResultDTO | undefined
): BattleTotals | null =>
  result === undefined || result.attacker_squads.length === 0
    ? null
    : {
        enemies: result.target_squads.map(readSquadTotals),
        enemyHealth: result.enemy_remaining_hit_points_ratio,
        own: result.attacker_squads.map(readSquadTotals),
        ownHealth: result.player_remaining_hit_points_ratio,
      };

const readTotals = (stats: HeroBattleStatsResponse): BattleTotals => ({
  enemies: stats.target_squads.map(readSquadTotals),
  enemyHealth: stats.target_remaining_hit_points_ratio,
  own: stats.attacker_squads.map(readSquadTotals),
  ownHealth: stats.attacker_remaining_hit_points_ratio,
});

const readResult = (
  data: HeroBattleDataDTO | undefined
): { result: BattleResult; stars: number } => ({
  result:
    RESULTS[data?.result?.state ?? HeroBattleState.HeroBattleState_ACTIVE],
  stars: data?.result?.stars ?? 0,
});

const readInputs = ({
  recorded_actions,
}: HeroFinishWaveRequest): BattleInput[] =>
  recorded_actions.flatMap(({ action, time }): BattleInput[] => {
    const at = fixedPoint(time);
    if (action.oneofKind === "trigger_ability_for_unit") {
      const { unit_id } = action.trigger_ability_for_unit;
      return [{ at, bodyId: unit_id, kind: "ability" }];
    }
    return action.oneofKind === "try_toggle_auto_battle"
      ? [{ at, bodyId: null, kind: "auto" }]
      : [];
  });

const readLeft = ({
  stats_after_wave,
}: HeroFinishWaveRequest): BattleBody[] => {
  const bodies = new Map<number, BattleBody>();
  for (const { fp_stat_by_unit, stat_definition_id } of stats_after_wave) {
    for (const [key, value] of Object.entries(fp_stat_by_unit)) {
      const id = Number(key);
      const body = bodies.get(id) ?? { focus: 0, health: 0, id };
      if (stat_definition_id === HEALTH) {
        body.health = fixedPoint(value);
      } else if (stat_definition_id === FOCUS) {
        body.focus = fixedPoint(value);
      }
      bodies.set(id, body);
    }
  }
  return [...bodies.values()];
};

const readWave = (
  request: HeroFinishWaveRequest,
  data: HeroBattleDataDTO | undefined
): BattleEvent => ({
  battleId: hexOf(request.battle_id),
  clock: fixedPoint(request.last_update_time),
  fought: fixedPoint(request.battle_time),
  inputs: readInputs(request),
  isAuto: request.used_auto_battle,
  kind: "wave",
  left: readLeft(request),
  location: readPlace(data),
  nextEnemies: (data?.enemy_units ?? []).map(readSquad),
  speed: request.battle_speed,
  ...readResult(data),
  totals: readResultTotals(request.client_result),
});

const millis = (timestamp: Timestamp | undefined): number =>
  timestamp === undefined ? 0 : Timestamp.toDate(timestamp).getTime();

const readPvpHistory = (
  { history, alliance_by_player_id }: PvpBattleHistoryResponse,
  request: PvpBattleHistoryRequest | null
): PastBattle[] =>
  history.flatMap((entry) => {
    const named = (player: PlayerInfoDTO | undefined) =>
      playerOf(player, alliance_by_player_id[Number(player?.id ?? 0)]);
    const attacker = named(entry.attacker);
    const defender = named(entry.target);
    return entry.stage_results.map((stage, index): PastBattle => ({
      at: millis(entry.battle_ended),
      ...(attacker !== undefined && { attacker }),
      battleId: hexOf(stage.battle_id),
      ...(defender !== undefined && { defender }),
      enemies: stage.enemy_units.map(readSquad),
      location: {
        ...(request !== null && {
          eventId: String(request.event_id),
          pvp: shortId(request.pvp_event_component_id),
        }),
        stage: index,
        type: "PvpBattleLocationDataDTO",
      },
      own: stage.player_units.map(readSquad),
      points: stage.point_change,
      result: stage.won ? "won" : "lost",
    }));
  });

/** Entries about battles; the others are about repairs, garrisons and the like. */
const ATLANTIS_RESULTS: Readonly<
  Partial<Record<WoABattleLogTypeDTO, BattleResult | null>>
> = {
  [WoABattleLogTypeDTO.DAMAGED_ENEMIES]: null,
  [WoABattleLogTypeDTO.SLOT_BREACHED]: "won",
  [WoABattleLogTypeDTO.DEFENSE_WON]: "won",
  [WoABattleLogTypeDTO.SLOT_BREACHED_DEFENSE]: "lost",
};
const DEFENSES: ReadonlySet<WoABattleLogTypeDTO> = new Set([
  WoABattleLogTypeDTO.DEFENSE_WON,
  WoABattleLogTypeDTO.SLOT_BREACHED_DEFENSE,
]);

const readAtlantisLog = (
  { entries }: WoABattleLogResponse,
  request: WoABattleLogRequest | null
): PastBattle[] =>
  entries.flatMap((entry): PastBattle[] => {
    const battleId = hexOf(entry.battle_id);
    const result = ATLANTIS_RESULTS[entry.log_type];
    if (battleId === "" || result === undefined) {
      return [];
    }
    // The log only has ids; the names come from the alliance, or from the replay.
    const ally: BattlePlayer = { id: String(entry.player_id), name: "" };
    const opponent: BattlePlayer = {
      id: String(entry.opponent_player_id),
      name: "",
    };
    const isDefense = DEFENSES.has(entry.log_type);
    return [
      {
        at: millis(entry.created_at),
        attacker: isDefense ? opponent : ally,
        battleId,
        defender: isDefense ? ally : opponent,
        enemies: [],
        location: {
          ...(request !== null && { eventId: String(request.event_id) }),
          poi: entry.poi_index,
          type: "WoABattleLocationDTO",
        },
        own: [],
        result,
      },
    ];
  });

/** Decodes a request, or null when it isn't what its path should carry. */
const decode = <T>(
  message: { fromBinary: (data: Uint8Array) => T },
  request: Uint8Array | undefined
): T | null => {
  try {
    return request === undefined ? null : message.fromBinary(request);
  } catch {
    return null;
  }
};

const readCall = ({ answer, isDone, pathname, request }: AnsweredCall) => {
  if (answer?.response === undefined || !isDone) {
    return [];
  }
  const events: BattleEvent[] = [];
  const { response } = answer;
  if (Any.contains(response, HeroStartBattleResponse)) {
    const data = Any.unpack(response, HeroStartBattleResponse).battle_data;
    if (data !== undefined) {
      events.push({
        battleId: hexOf(data.battle_id),
        enemies: data.enemy_units.map(readSquad),
        kind: "start",
        location: readPlace(data),
        own: data.player_units.map(readSquad),
        ...readResult(data),
      });
    }
  } else if (pathname === COMPLETE_WAVE_PATH) {
    const wave = decode(HeroFinishWaveRequest, request);
    if (wave !== null) {
      const data = Any.contains(response, HeroFinishWaveResponse)
        ? Any.unpack(response, HeroFinishWaveResponse).battle_data
        : undefined;
      events.push(readWave(wave, data));
    }
  } else if (Any.contains(response, PvpBattleHistoryResponse)) {
    const asked =
      pathname === PVP_HISTORY_PATH
        ? decode(PvpBattleHistoryRequest, request)
        : null;
    events.push({
      battles: readPvpHistory(
        Any.unpack(response, PvpBattleHistoryResponse),
        asked
      ),
      kind: "past",
    });
  } else if (Any.contains(response, WoABattleLogResponse)) {
    const asked =
      pathname === ATLANTIS_LOG_PATH
        ? decode(WoABattleLogRequest, request)
        : null;
    events.push({
      battles: readAtlantisLog(
        Any.unpack(response, WoABattleLogResponse),
        asked
      ),
      kind: "past",
    });
  }
  return events;
};

/** What a captured response (base64) and the call it answers say about battles, in order. */
export const readBattleEvents = (
  base64: string,
  call: GameCall
): BattleEvent[] => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return [];
  }
  const events = readCalls(call, wrapped).flatMap(readCall);
  // After the calls: these belong to a battle that one of them started or ended.
  for (const message of [
    ...collectResponses(wrapped),
    ...collectPushes(wrapped),
  ]) {
    if (Any.contains(message, HeroBattleStatsResponse)) {
      const stats = Any.unpack(message, HeroBattleStatsResponse);
      events.push({
        battleId: hexOf(stats.battle_uuid),
        kind: "totals",
        totals: readTotals(stats),
      });
    }
  }
  return events;
};

export interface KnownPlayers {
  /** The ids of each alliance's members; the game also lists rivals. */
  alliances: string[][];
  /** Names by player id. */
  names: Record<string, string>;
  /** The player's own id, or null when the response doesn't tell. */
  ownId: string | null;
}

/** Who is who: the player themself at startup, and the members of an alliance. */
export const readPlayers = (base64: string): KnownPlayers => {
  const players: KnownPlayers = {
    alliances: [],
    names: {},
    ownId: null,
  };
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return players;
  }
  for (const message of [
    ...collectResponses(wrapped),
    ...collectPushes(wrapped),
  ]) {
    if (Any.contains(message, PlayerDTO)) {
      const { display_name, id, username } = Any.unpack(message, PlayerDTO);
      players.ownId = String(id);
      players.names[players.ownId] = display_name || username;
    } else if (Any.contains(message, AllianceMembersResponse)) {
      const profiles = Any.unpack(
        message,
        AllianceMembersResponse
      ).members.flatMap(({ player_profile }) => player_profile ?? []);
      players.alliances.push(profiles.map(({ id }) => String(id)));
      for (const { id, name } of profiles) {
        players.names[String(id)] = name;
      }
    }
  }
  return players;
};
