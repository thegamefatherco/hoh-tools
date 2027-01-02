import {
  collectPushes,
  collectResponses,
  readWrapped,
} from "./equipment-events.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import type { Duration } from "./generated/ts/google/protobuf/duration.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import {
  InventoryDTO,
  InventoryUpdateDTO,
  StorageCapTraitDataDTO,
} from "./generated/ts/inventory.ts";
import type { InventoryEntryDTO } from "./generated/ts/inventory.ts";
import {
  CronRegeneratingTraitDataDTO,
  GameRegeneratingTraitDataDTO,
} from "./generated/ts/resource.ts";
import { SubscriptionsDTO } from "./generated/ts/shop.ts";
import {
  ReworkedWonderDTO,
  ReworkedWondersDTO,
} from "./generated/ts/wonder.ts";

/** What a game response says about the player's resources, and what raises their limits. */

const RESOURCE_PREFIX = "resource.";
const WONDER_PREFIX = "wonder.Wonder_";
const BENEFIT_PREFIX = "subscription_benefit.";
const MS_PER_SECOND = 1000;
const NANOS_PER_MS = 1_000_000;

/** The amount of one resource. Plain JSON, so it can be stored. */
export interface ResourceReading {
  amount: number;
  /** What rewards added to the limit; only with a full list of resources. */
  extraLimit?: number;
  id: string;
  /** The game's own word that nothing more comes; only with a full list. */
  isFull?: boolean;
  /**
   * A moment one refill came or comes, in milliseconds since the epoch: all others are whole
   * periods away. Only full lists have it: what the player spends is sent without its timer.
   */
  refillAt?: number;
}

export interface ResourceEvents {
  /** Active subscription benefits ("STORAGE_CAPACITY"), or null when the response has none to tell. */
  benefits: string[] | null;
  readings: ResourceReading[];
  /** Levels of active wonders, 0 for an inactive one, by id ("Capital_TowerOfPisa"). */
  wonders: Record<string, number>;
}

const withoutPrefix = (id: string, prefix: string): string =>
  id.startsWith(prefix) ? id.slice(prefix.length) : id;

const millis = (timestamp: Timestamp): number =>
  Timestamp.toDate(timestamp).getTime();

const durationMs = (duration: Duration | undefined): number =>
  duration === undefined
    ? 0
    : Number(duration.seconds) * MS_PER_SECOND +
      Math.floor(duration.nanos / NANOS_PER_MS);

const timerOf = (
  trait: GameRegeneratingTraitDataDTO
): Pick<ResourceReading, "extraLimit" | "isFull" | "refillAt"> => ({
  extraLimit: Number(trait.from_rewards),
  isFull: trait.completed,
  ...(trait.last_update !== undefined && {
    // While full, the remaining time is what has passed since the last refill would have come.
    // Below the limit it is what carried over to the next one, which comes that much sooner.
    refillAt:
      millis(trait.last_update) -
      (trait.completed ? 0 : durationMs(trait.remaining_time)),
  }),
});

const toReading = ({
  amount,
  definition_id,
  traits,
}: InventoryEntryDTO): ResourceReading => {
  const reading: ResourceReading = {
    amount: Number(amount),
    id: withoutPrefix(definition_id, RESOURCE_PREFIX),
  };
  for (const trait of traits) {
    if (Any.contains(trait, GameRegeneratingTraitDataDTO)) {
      Object.assign(
        reading,
        timerOf(Any.unpack(trait, GameRegeneratingTraitDataDTO))
      );
    } else if (Any.contains(trait, CronRegeneratingTraitDataDTO)) {
      const { next_update } = Any.unpack(trait, CronRegeneratingTraitDataDTO);
      if (next_update !== undefined) {
        reading.refillAt = millis(next_update);
      }
    } else if (Any.contains(trait, StorageCapTraitDataDTO)) {
      reading.extraLimit = Number(
        Any.unpack(trait, StorageCapTraitDataDTO).from_rewards
      );
    }
  }
  return reading;
};

/** What a captured response (base64) says about resources; empty when it says nothing. */
export const readResourceEvents = (base64: string): ResourceEvents => {
  const events: ResourceEvents = { benefits: null, readings: [], wonders: {} };
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return events;
  }
  const readings = new Map<string, ResourceReading>();
  const keepWonder = ({
    definition,
    is_active,
    level,
  }: ReworkedWonderDTO): void => {
    events.wonders[withoutPrefix(definition, WONDER_PREFIX)] = is_active
      ? level
      : 0;
  };
  // Pushes come after the response they belong to, so the newest amount wins.
  for (const message of [
    ...collectResponses(wrapped),
    ...collectPushes(wrapped),
  ]) {
    for (const type of [InventoryDTO, InventoryUpdateDTO]) {
      if (Any.contains(message, type)) {
        for (const entry of Any.unpack(message, type).entries) {
          if (entry.definition_id.startsWith(RESOURCE_PREFIX)) {
            const reading = toReading(entry);
            readings.set(reading.id, {
              ...readings.get(reading.id),
              ...reading,
            });
          }
        }
      }
    }
    if (Any.contains(message, ReworkedWondersDTO)) {
      for (const wonder of Any.unpack(message, ReworkedWondersDTO).wonders) {
        keepWonder(wonder);
      }
    } else if (Any.contains(message, ReworkedWonderDTO)) {
      keepWonder(Any.unpack(message, ReworkedWonderDTO));
    } else if (Any.contains(message, SubscriptionsDTO)) {
      events.benefits = Any.unpack(message, SubscriptionsDTO)
        .subscriptions.filter(({ is_entitled }) => is_entitled)
        .flatMap(({ subscription_benefit_definition_ids }) =>
          subscription_benefit_definition_ids.map((id) =>
            withoutPrefix(id, BENEFIT_PREFIX)
          )
        );
    }
  }
  events.readings = [...readings.values()];
  return events;
};
