import type { Reward } from "./types.ts";

/** Turns the game's reward messages into `Reward`s, for the extractor (JSON) and the decoder. */

/** The fields of the reward messages that matter here; each message has some of them. */
export interface RawReward {
  /** "type.googleapis.com/ResourceRewardDTO". */
  "@type": string;
  amount?: bigint | number | string;
  base_data?: { id?: string };
  chances?: number[];
  dynamic_definition_id?: string;
  hero_definition_id?: string;
  id?: string;
  instant_selection_kit?: string;
  output_resource_definition_id?: string;
  premium?: number;
  rarity_definition_pool_id?: string;
  regular?: number;
  relic_definition_id?: string;
  resource?: string;
  rewards?: RawReward[];
  selection_kit?: string;
  slot_type_definition_pool_id?: string;
}

/** "resource.campaign_energy" → "campaign_energy". */
export const withoutType = (id: string): string =>
  id.slice(id.indexOf(".") + 1);

const typeOf = (reward: RawReward): string => {
  const type = reward["@type"];
  return type.slice(type.lastIndexOf("/") + 1);
};

const RELIC_REWARD = "relic_reward.";
const POOL = /^.*Equipment_Reward_/u;

const equipmentId = (reward: RawReward): string =>
  [reward.rarity_definition_pool_id, reward.slot_type_definition_pool_id]
    .map((pool) => (pool ?? "").replace(POOL, ""))
    .filter((part) => part !== "")
    .join("_");

/** How each message becomes rewards, by its type. `compact` converts the ones inside it. */
const CONVERTERS: Readonly<
  Record<
    string,
    (
      reward: RawReward,
      amount: number,
      compact: (rewards: readonly RawReward[]) => Reward[]
    ) => Reward[]
  >
> = {
  DynamicActionChangeRewardDTO: (
    { dynamic_definition_id: id = "" },
    amount
  ) => [{ amount: Math.max(1, amount), id: withoutType(id), kind: "dynamic" }],
  EquipmentRewardDTO: (reward, amount) => [
    { amount, id: equipmentId(reward), kind: "equipment" },
  ],
  EquivalentRewardDTO: ({ output_resource_definition_id: id = "" }) => [
    { amount: 0, id: withoutType(id), kind: "resource" },
  ],
  GameDesignReference: ({ id = "" }) => [
    {
      id: withoutType(id),
      kind: id.startsWith(RELIC_REWARD) ? "relic" : "other",
    },
  ],
  GoodRewardDTO: () => [{ kind: "goods" }],
  HeroRewardDTO: ({ hero_definition_id: id = "" }) => [
    { id: withoutType(id), kind: "hero" },
  ],
  IncreaseExpansionRightRewardDTO: ({ premium = 0, regular = 0 }) => [
    { amount: regular + premium, kind: "expansions" },
  ],
  InstantSelectionKitRewardDTO: (
    { instant_selection_kit: id = "" },
    amount
  ) => [{ amount, id: withoutType(id), kind: "kit" }],
  // A container's rewards take its place.
  LootContainerRewardDTO: ({ rewards = [] }, _amount, compact) =>
    compact(rewards),
  MysteryChestRewardDTO: ({ chances = [], rewards = [] }, _amount, compact) => {
    // An option with a chance of 0 is never picked.
    const options = rewards
      .filter((_, index) => (chances[index] ?? 1) > 0)
      .map((option) => compact([option]));
    return options.length === 1
      ? (options[0] ?? [])
      : [{ kind: "chest", options }];
  },
  OverflowResourceRewardDTO: ({ resource = "" }, amount) => [
    { amount, id: withoutType(resource), kind: "resource" },
  ],
  RelicRewardDTO: ({ relic_definition_id: id = "" }) => [
    { id: withoutType(id), kind: "relic" },
  ],
  ResourceRewardDTO: ({ resource = "" }, amount) => [
    { amount, id: withoutType(resource), kind: "resource" },
  ],
  RewardDefinitionDTO: ({ rewards = [] }, _amount, compact) => compact(rewards),
  SelectionKitRewardDTO: ({ selection_kit: id = "" }, amount) => [
    { amount, id: withoutType(id), kind: "kit" },
  ],
};

export const compactRewards = (rewards: readonly RawReward[]): Reward[] =>
  rewards.flatMap((reward): Reward[] => {
    const type = typeOf(reward);
    const convert = CONVERTERS[type];
    return convert === undefined
      ? [{ id: reward.base_data?.id || reward.id || type, kind: "other" }]
      : convert(reward, Number(reward.amount ?? 0), compactRewards);
  });
