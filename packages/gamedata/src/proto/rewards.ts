import type { IMessageType } from "@protobuf-ts/runtime";

import { compactRewards } from "../rewards/compact.ts";
import type { RawReward } from "../rewards/compact.ts";
import type { Reward } from "../rewards/types.ts";
import { EquipmentRewardDTO } from "./generated/ts/equipment.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { HeroRewardDTO } from "./generated/ts/hero.ts";
import { InstantSelectionKitRewardDTO } from "./generated/ts/instant_selection_kit.ts";
import { RelicRewardDTO } from "./generated/ts/relic.ts";
import {
  DynamicActionChangeRewardDTO,
  EquivalentRewardDTO,
  GoodRewardDTO,
  IncreaseExpansionRightRewardDTO,
  LootContainerRewardDTO,
  MysteryChestRewardDTO,
  OverflowResourceRewardDTO,
  ResourceRewardDTO,
  RewardDefinitionDTO,
  SelectionKitRewardDTO,
} from "./generated/ts/reward.ts";
import { GameDesignReference } from "./generated/ts/startup.ts";

/** The rewards of a game message as plain JSON. */

/** Every reward that gets words of its own. Their fields are the ones `RawReward` lists. */
const REWARD_TYPES = [
  DynamicActionChangeRewardDTO,
  EquipmentRewardDTO,
  EquivalentRewardDTO,
  GameDesignReference,
  GoodRewardDTO,
  HeroRewardDTO,
  IncreaseExpansionRightRewardDTO,
  InstantSelectionKitRewardDTO,
  LootContainerRewardDTO,
  MysteryChestRewardDTO,
  OverflowResourceRewardDTO,
  RelicRewardDTO,
  ResourceRewardDTO,
  RewardDefinitionDTO,
  SelectionKitRewardDTO,
] as unknown as readonly IMessageType<
  Omit<RawReward, "@type" | "rewards"> & { rewards?: Any[] }
>[];

const unpack = (packed: Any): RawReward => {
  const raw = { "@type": packed.type_url };
  const type = REWARD_TYPES.find((entry) => Any.contains(packed, entry));
  if (type === undefined) {
    return raw;
  }
  const { rewards, ...fields } = Any.unpack(packed, type);
  return { ...fields, ...raw, rewards: rewards?.map(unpack) };
};

export const readRewards = (packed: readonly Any[] | undefined): Reward[] =>
  compactRewards((packed ?? []).map(unpack));
