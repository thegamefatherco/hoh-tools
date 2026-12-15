import { collectPushes, readWrapped } from "./equipment-events.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import { HeroTreasureHuntEventStateDTO } from "./generated/ts/hero_treasure_hunt.ts";
import { InGameEventPush } from "./generated/ts/ingame_event.ts";

/**
 * Reads the player's Treasure Hunt progress from a game response. The startup response lists
 * every event, each Treasure Hunt with the player's state in it: the last one and the next one
 * can both be there.
 */

const UNIT_PREFIX = "unit.Unit_";
const HIT_POINTS = "unit_stat.HitPoints";

/** Where the player is in one Treasure Hunt event. Plain JSON, so it can be stored. */
export interface HuntProgress {
  /** Hero ids with no hit points left: out until healed. */
  defeated: string[];
  /** 0-based position in the stage of the next encounter. */
  encounter: number;
  /** Milliseconds since the epoch. */
  endsAt: number;
  eventId: string;
  /** Battles each exhausted hero still has to rest for, by hero id. */
  exhausted: Record<string, number>;
  /** 0-based; the number of stages once the tier is cleared. */
  stage: number;
  startsAt: number;
  /** 0-based difficulty. */
  tier: number;
}

const heroIdOf = (unitId: string): string =>
  unitId.startsWith(UNIT_PREFIX) ? unitId.slice(UNIT_PREFIX.length) : unitId;

const millis = (timestamp: Timestamp | undefined): number =>
  timestamp === undefined ? 0 : Timestamp.toDate(timestamp).getTime();

/** Every Treasure Hunt event a captured response (base64) carries the player's state of. */
export const readHuntProgress = (base64: string): HuntProgress[] => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return [];
  }
  const found: HuntProgress[] = [];
  for (const push of collectPushes(wrapped)) {
    if (!Any.contains(push, InGameEventPush)) {
      continue;
    }
    for (const event of Any.unpack(push, InGameEventPush).events) {
      const packed = Object.values(event.component_states).find((state) =>
        Any.contains(state, HeroTreasureHuntEventStateDTO)
      );
      if (packed !== undefined) {
        const state = Any.unpack(packed, HeroTreasureHuntEventStateDTO);
        found.push({
          defeated: state.stored_stats
            .filter(
              (stat) =>
                stat.unit_stat_definition_id === HIT_POINTS &&
                (stat.value?.raw_value ?? 0n) <= 0n
            )
            .map((stat) => heroIdOf(stat.hero_unit_definition_id)),
          encounter: state.encounter,
          endsAt: millis(event.end),
          eventId: String(event.id),
          exhausted: Object.fromEntries(
            state.exhaustion_states
              .filter((entry) => entry.exhaustion_duration > 0)
              .map((entry) => [
                heroIdOf(entry.hero_unit_definition_id),
                entry.exhaustion_duration,
              ])
          ),
          stage: state.stage,
          startsAt: millis(event.start),
          tier: state.difficulty,
        });
      }
    }
  }
  return found;
};
