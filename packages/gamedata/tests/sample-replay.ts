/** A made-up recording in the game's format: two against two, 4 seconds long. */
import {
  HeroAbilityLogEntry,
  HeroAbilityLogEntry_Trigger,
  HeroBattleEndLogEntry_BattleEndTypeDTO,
  HeroEffectLogEntry,
} from "../src/proto/generated/ts/hero_battle_log.ts";
import type { HeroBattleLogEntry } from "../src/proto/generated/ts/hero_battle_log.ts";
import { BattleReplayDTO } from "../src/proto/generated/ts/hero_battle_replay.ts";

const FIXED_POINT_ONE = 65_536;
const fixed = (value: number) => ({
  raw_value: BigInt(Math.round(value * FIXED_POINT_ONE)),
});
const body = (id: number) => ({
  location_x: 0,
  location_y: 0,
  unit_id_in_battle: id,
});
const HERO = { definition_id: "unit.Unit_Hatshepsut" };
const SOLDIER = { definition_id: "unit.Unit_IberianEra_Player_Jinete" };
const ENEMY = { definition_id: "unit.Unit_Odysseus" };
const withHealth = (unit: { definition_id: string }, health: number) => ({
  ...unit,
  stat_values: { "unit_stat.MaxHitPoints": fixed(health) },
});
const stats = (
  unit: { definition_id: string },
  battle_unit_id: number,
  battlefield_slot: number,
  is_hero: boolean
) => ({ ...unit, battle_unit_id, battlefield_slot, is_hero });

const hit = (
  id: number,
  damage_dealt: number,
  crit = false,
  dodge = false
) => ({
  crit,
  damage_dealt,
  dodge,
  target: body(id),
});
const at = (millis: number, log: HeroBattleLogEntry["log"]) => ({
  log,
  millis_since_wave_start: BigInt(millis),
});
const death = (unit_id_in_battle: number): HeroBattleLogEntry["log"] => ({
  oneofKind: "unit_death",
  unit_death: { unit_id_in_battle },
});
const effect = (
  effect_id: number,
  effect_parent_id: number,
  target: number,
  what: HeroEffectLogEntry["effect"]
): HeroBattleLogEntry["log"] => ({
  effect: HeroEffectLogEntry.create({
    effect: what,
    effect_id,
    effect_parent_id,
    origin_unit: body(1),
    target_unit: body(target),
  }),
  oneofKind: "effect",
});
const health = (
  change: number,
  crit = false
): HeroEffectLogEntry["effect"] => ({
  oneofKind: "stat_change",
  stat_change: {
    change,
    crit,
    dodge: false,
    stat_definition_id: "unit_stat.HitPoints",
  },
});

/** Hero 1 and soldier 2 against hero 11. The soldier falls, then the enemy. */
export const SAMPLE_REPLAY = BattleReplayDTO.create({
  attacker_snapshot: { battle_power: 5000n, name: "Ann", player_id: 8n },
  config: {
    player_squads: [
      {
        hero: withHealth(HERO, 1000),
        spawn_point_id: 1,
        support: withHealth(SOLDIER, 200),
      },
    ],
    waves: [
      { enemy_squads: [{ hero: withHealth(ENEMY, 800), spawn_point_id: 5 }] },
    ],
  },
  defender_snapshot: { alliance_name: "Reds", name: "Bob", player_id: 9n },
  format_version: 1,
  result: {
    attacker_squads: [
      {
        hero_stats: {
          damage_dealt: 700,
          damage_taken: 100,
          healed: 50,
          unit_definition_id: HERO.definition_id,
        },
        support_unit_stats: {
          damage_dealt: 100,
          damage_taken: 200,
          unit_definition_id: SOLDIER.definition_id,
        },
      },
    ],
    enemy_unit_stats: [stats(ENEMY, 11, 5, true)],
    is_win: true,
    player_unit_stats: [stats(HERO, 1, 1, true), stats(SOLDIER, 2, 1, false)],
    target_squads: [
      {
        hero_stats: {
          damage_dealt: 300,
          damage_taken: 800,
          unit_definition_id: ENEMY.definition_id,
        },
      },
    ],
  },
  waves: [
    {
      event_log: {
        logs: [
          at(500, {
            attack: {
              attacker: body(2),
              projectile_fired_at_millis: 0n,
              targets: [hit(11, 100)],
            },
            oneofKind: "attack",
          }),
          at(1000, {
            attack: {
              attacker: body(11),
              projectile_fired_at_millis: 0n,
              targets: [hit(2, 200, true), hit(1, 100), hit(1, 0, false, true)],
            },
            oneofKind: "attack",
          }),
          at(1000, death(2)),
          at(2000, {
            ability: HeroAbilityLogEntry.create({
              ability_definition_id: "ability.Hatshepsut_12",
              ability_id: 70,
              trigger: HeroAbilityLogEntry_Trigger.PLAYER_MANUAL,
              trigger_unit: body(1),
            }),
            oneofKind: "ability",
          }),
          at(2000, effect(80, 70, 11, { oneofKind: "stun", stun: {} })),
          at(2500, effect(81, 70, 1, health(50))),
          at(3000, {
            effect_end: { effect_id: 80, effect_target_index: 0 },
            oneofKind: "effect_end",
          }),
          at(3500, effect(82, 81, 11, health(-700, true))),
          at(3500, death(11)),
          at(4000, {
            battle_end: {
              type: HeroBattleEndLogEntry_BattleEndTypeDTO.ByTeamDeath,
            },
            oneofKind: "battle_end",
          }),
        ],
      },
      keyframes: [
        {
          millis_since_wave_start: 0n,
          units: [
            { unit_id_in_battle: 1, x: 0, y: 5 },
            { unit_id_in_battle: 2, x: 2, y: 5 },
            { unit_id_in_battle: 11, x: 20, y: 5 },
          ],
        },
        {
          millis_since_wave_start: 2000n,
          units: [
            { unit_id_in_battle: 1, x: 4, y: 5 },
            { unit_id_in_battle: 11, x: 10, y: 7 },
          ],
        },
      ],
    },
  ],
});
