import type { IMessageType } from "@protobuf-ts/runtime";

import { withoutType } from "../rewards/compact.ts";
import type { Reward } from "../rewards/types.ts";
import { LeaderboardPlayerResourceEventStateDTO } from "./generated/ts/event_leaderboard.ts";
import { EventTaskComponentDTO } from "./generated/ts/event_task.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import {
  HeroTreasureHuntEventComponentDTO,
  HeroTreasureHuntEventStateDTO,
} from "./generated/ts/hero_treasure_hunt.ts";
import { InGameEventStateDTO } from "./generated/ts/ingame_event.ts";
import type { InGameEventDTO } from "./generated/ts/ingame_event.ts";
import type { ActionComponentDTO } from "./generated/ts/init.ts";
import { InventoryDTO } from "./generated/ts/inventory.ts";
import { ResourceRewardDTO } from "./generated/ts/reward.ts";
import {
  RewardLaneEventComponentDTO,
  RewardLaneEventStateDTO,
} from "./generated/ts/reward_lane_event.ts";
import {
  OpenRiftTaskDTO,
  RiftEventComponentDTO,
  RiftPromotionEventComponentDTO,
  RiftPromotionEventStateDTO,
  RiftPromotionPush,
} from "./generated/ts/rift.ts";
import type { RiftPromotionDTO } from "./generated/ts/rift.ts";
import {
  SeasonPassDefinitionDTO,
  SeasonPassEventDTO,
} from "./generated/ts/season_pass.ts";
import type { SeasonPassPlayerStateDTO } from "./generated/ts/season_pass.ts";
import { readRewards } from "./rewards.ts";

/** What an event offers: its milestones, and what it changes about the portals. */

export interface Milestone {
  /** Of the free rewards, or of the paid ones where there are no others. */
  isCollected: boolean;
  /** The total to reach, from the start of the track or of its current round. */
  points: number;
  /** Only with the paid pass; absent when the milestone has none. */
  premium?: Reward[];
  rewards: Reward[];
}

export interface MilestoneTrack {
  id: string;
  /** Points of the player, levels of an allied culture's wonder, or points of the alliance. */
  kind: "alliance" | "level" | "pass" | "points";
  /** What the player has, in the same terms as the milestones; null when the game didn't tell. */
  progress: number | null;
  /** Of a track that starts over when it is done: which time this is, from 1. */
  round?: number;
  steps: Milestone[];
}

export interface PortalPromotion {
  /** After this many 5-stars (or 4-stars) that aren't featured, the next one is; 0 without. */
  guaranteedAfter: number;
  /** Heroes or relics with a better chance. */
  featured: Reward[];
  id: string;
  /** False until the promotion starts: the game tells its portals and chances only then. */
  isActive: boolean;
  /** How much likelier the featured ones are; 1 when they aren't. */
  multiplier: number;
  /** Portals it counts for, without prefix. */
  portals: string[];
  /** [stars, how much likelier], for promotions of a whole star rating. */
  starMultipliers: [stars: number, multiplier: number][];
}

/** Points for every pull from any of some portals. */
export interface PullPoints {
  points: number;
  portals: string[];
}

export interface EventDetails {
  milestones?: MilestoneTrack[];
  /** Portals that are open because of the event. */
  portals?: string[];
  promotions?: PortalPromotion[];
  pullPoints?: PullPoints[];
}

/** What a response tells about the player besides its events. */
export interface EventContext {
  /** Amounts by resource id; null when the response has no inventory. */
  amounts: ReadonlyMap<string, number> | null;
  promotions: ReadonlyMap<string, RiftPromotionDTO>;
}

const WONDER_LEVEL = "event_city_progress";
const unpackAll = <T extends object>(
  packed: readonly Any[],
  type: IMessageType<T>
): T[] =>
  packed
    .filter((any) => Any.contains(any, type))
    .map((any) => Any.unpack(any, type));

export const readEventContext = (pushes: readonly Any[]): EventContext => {
  const inventories = unpackAll(pushes, InventoryDTO);
  return {
    amounts:
      inventories.length === 0
        ? null
        : new Map(
            inventories.flatMap(({ entries }) =>
              entries.map((entry) => [
                withoutType(entry.definition_id),
                Number(entry.amount),
              ])
            )
          ),
    promotions: new Map(
      unpackAll(pushes, RiftPromotionPush).flatMap(({ promotion }) =>
        promotion.map((entry) => [String(entry.id), entry])
      )
    ),
  };
};

/** Milestones by the points they need, as reward lanes and hunts list them. */
const stepsOf = (
  rewards: Readonly<Record<string, ActionComponentDTO>>,
  collected: readonly number[]
): Milestone[] =>
  Object.entries(rewards)
    .map(([points, action]) => ({
      isCollected: collected.includes(Number(points)),
      points: Number(points),
      rewards: readRewards(action.rewards),
    }))
    .toSorted((left, right) => left.points - right.points);

const passTrack = (
  pass: SeasonPassDefinitionDTO,
  state: SeasonPassPlayerStateDTO | undefined
): MilestoneTrack => {
  const checkpoints = pass.checkpoints.toSorted(
    (left, right) => left.order - right.order
  );
  /** Checkpoints cost their points on top of the one before, and can cost more every round. */
  const costsOf = (round: number): number[] =>
    checkpoints.map(({ required_progress_by_cycle: costs }) =>
      Number(costs[round] ?? costs.at(-1) ?? 0)
    );
  let round = 0;
  let costs = costsOf(round);
  let progress = Number(state?.progress ?? 0);
  if (pass.is_endless) {
    let total = costs.reduce((sum, cost) => sum + cost, 0);
    while (total > 0 && progress >= total) {
      progress -= total;
      round += 1;
      costs = costsOf(round);
      total = costs.reduce((sum, cost) => sum + cost, 0);
    }
  }
  const claimedBefore = round * checkpoints.length;
  const isClaimed = (order: number, isPremium: boolean): boolean => {
    const position = claimedBefore + order;
    const [last, single] = isPremium
      ? [state?.premium_checkpoint, state?.premium_checkpoints_claimed]
      : [state?.regular_checkpoint, state?.regular_checkpoints_claimed];
    return position <= (last ?? 0) || (single ?? []).includes(position);
  };
  let points = 0;
  return {
    id: withoutType(pass.id),
    kind: "pass",
    progress: state === undefined ? null : progress,
    ...(pass.is_endless && { round: round + 1 }),
    steps: checkpoints.map((checkpoint, index) => {
      points += costs[index] ?? 0;
      const special = checkpoint.checkpoint_rewards.find(
        ({ cycle }) => cycle === round
      );
      const { premium_rewards, regular_rewards } = special ?? checkpoint;
      const premium = readRewards(premium_rewards);
      return {
        // A pass that is only for payers has nothing else to collect.
        isCollected: isClaimed(checkpoint.order, regular_rewards.length === 0),
        points,
        ...(premium.length > 0 && { premium }),
        rewards: readRewards(regular_rewards),
      };
    }),
  };
};

const readMilestones = (
  components: readonly Any[],
  { component_states: states, state: eventState }: InGameEventDTO,
  { amounts }: EventContext
): MilestoneTrack[] => {
  const packedStates = Object.values(states);
  const stateOf = <T extends object>(
    id: string,
    type: IMessageType<T>
  ): T | undefined => {
    const packed = states[id];
    return packed !== undefined && Any.contains(packed, type)
      ? Any.unpack(packed, type)
      : undefined;
  };
  const [leaderboard] = unpackAll(
    packedStates,
    LeaderboardPlayerResourceEventStateDTO
  );
  /** Runs of an event share their resource, so what the player has is the active run's. */
  const progressOf = (
    resource: string,
    lane: RewardLaneEventStateDTO | undefined
  ): number | null => {
    if (eventState === InGameEventStateDTO.ENDED) {
      return lane?.progress_at_event_end ?? null;
    }
    if (eventState !== InGameEventStateDTO.ACTIVE) {
      return null;
    }
    const points =
      leaderboard === undefined ? null : Number(leaderboard.points);
    return amounts === null ? points : (amounts.get(resource) ?? points ?? 0);
  };
  const lanes = unpackAll(components, RewardLaneEventComponentDTO).map(
    (lane): MilestoneTrack => {
      const resource = withoutType(lane.progress_resource_definition_id);
      const laneState = stateOf(lane.definition_id, RewardLaneEventStateDTO);
      return {
        id: withoutType(lane.definition_id),
        kind: resource === WONDER_LEVEL ? "level" : "points",
        progress: progressOf(resource, laneState),
        steps: stepsOf(lane.rewards, laneState?.collected_rewards ?? []),
      };
    }
  );
  const passStates = unpackAll(packedStates, SeasonPassEventDTO).map(
    ({ state }) => state
  );
  const passes = unpackAll(components, SeasonPassDefinitionDTO).map((pass) =>
    passTrack(
      pass,
      passStates.find((state) => state?.definition_id === pass.id)
    )
  );
  const hunts = unpackAll(components, HeroTreasureHuntEventComponentDTO).map(
    (hunt): MilestoneTrack => ({
      id: withoutType(hunt.definition_id),
      kind: "alliance",
      progress: null,
      steps: stepsOf(
        hunt.alliance_progress_rewards,
        stateOf(hunt.definition_id, HeroTreasureHuntEventStateDTO)
          ?.alliance_progress_rewards_collected ?? []
      ),
    })
  );
  return [...lanes, ...passes, ...hunts].filter(
    ({ steps }) => steps.length > 0
  );
};

const toFeatured = (ids: readonly string[]): Reward[] =>
  ids.map((id) => ({
    id: withoutType(id),
    kind: id.startsWith("relic.") ? "relic" : "hero",
  }));

const readPromotions = (
  components: readonly Any[],
  states: Readonly<Record<string, Any>>,
  context: EventContext
): PortalPromotion[] =>
  unpackAll(components, RiftPromotionEventComponentDTO).map((component) => {
    const packed = states[component.id];
    const active =
      packed !== undefined && Any.contains(packed, RiftPromotionEventStateDTO)
        ? context.promotions.get(
            String(Any.unpack(packed, RiftPromotionEventStateDTO).promotion_id)
          )
        : undefined;
    const planned = component.promotion_definition;
    const portals =
      active === undefined
        ? (component.rarity_promotion_definition?.affected_rifts ?? [])
        : [
            ...active.affected_rift_definition_ids,
            ...active.rarity_affected_rift_definition_ids,
          ];
    return {
      featured: toFeatured(
        active?.promoted_definition_ids ??
          planned?.promoted_definition_ids ??
          []
      ),
      guaranteedAfter: active?.guaranteed_pull_after ?? 0,
      id: withoutType(component.id),
      isActive: active !== undefined,
      multiplier: active?.chance_multiplier || 1,
      portals: [...new Set(portals.map(withoutType))],
      starMultipliers: (active?.rarity_multiplications ?? []).map(
        // `Rarity` counts from common, 0.
        ({ rarity, value }) => [rarity + 1, value]
      ),
    };
  });

const readPullPoints = (components: readonly Any[]): PullPoints[] =>
  unpackAll(components, EventTaskComponentDTO).flatMap(({ reward, task }) => {
    if (task === undefined || !Any.contains(task, OpenRiftTaskDTO)) {
      return [];
    }
    const { amount, rift_definition_ids } = Any.unpack(task, OpenRiftTaskDTO);
    const [points] = unpackAll(reward?.rewards ?? [], ResourceRewardDTO);
    return points === undefined
      ? []
      : [
          {
            points: Number(points.amount) / Math.max(1, Number(amount)),
            portals: rift_definition_ids.map(withoutType),
          },
        ];
  });

/** Only what the event has: most have none of it. */
export const readEventDetails = (
  event: InGameEventDTO,
  context: EventContext
): EventDetails => {
  const components = event.definition?.components ?? [];
  const states = event.component_states;
  const milestones = readMilestones(components, event, context);
  const portals = unpackAll(components, RiftEventComponentDTO).map((portal) =>
    withoutType(portal.rift_definition_id)
  );
  const promotions = readPromotions(components, states, context);
  const pullPoints = readPullPoints(components);
  return {
    ...(milestones.length > 0 && { milestones }),
    ...(portals.length > 0 && { portals }),
    ...(promotions.length > 0 && { promotions }),
    ...(pullPoints.length > 0 && { pullPoints }),
  };
};

/** What decides the player's dynamic rewards; null where the events don't tell. */
export interface RewardProfile {
  /** "age.ByzantineEra". */
  age: string | null;
  /** The 0-based difficulty of the Treasure Hunt. */
  tier: number | null;
}

export const readProfile = (
  events: readonly InGameEventDTO[]
): RewardProfile => {
  const states = events.flatMap(({ component_states }) =>
    Object.values(component_states)
  );
  // A hunt that hasn't started has no difficulty chosen yet.
  const started = events.filter(
    ({ state }) =>
      state === InGameEventStateDTO.ACTIVE ||
      state === InGameEventStateDTO.ENDED
  );
  const hunts = started.flatMap((event) =>
    unpackAll(
      Object.values(event.component_states),
      HeroTreasureHuntEventStateDTO
    ).map((state) => ({ startsAt: event.start?.seconds ?? 0n, state }))
  );
  const latest = hunts.toSorted((left, right) =>
    Number(right.startsAt - left.startsAt)
  )[0]?.state;
  const passAge = unpackAll(states, SeasonPassEventDTO).find(
    ({ state }) => (state?.age ?? "") !== ""
  )?.state?.age;
  return {
    age: passAge ?? (latest?.age_definition_for_rewards || null),
    tier: latest?.difficulty ?? null,
  };
};
