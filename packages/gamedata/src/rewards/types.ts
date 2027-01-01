/** Reward and portal data written by `scripts/extract/rewards.ts`. Ids drop their type prefix. */

/** One reward, as small plain JSON. An amount of 0 means the game doesn't tell it beforehand. */
export type Reward =
  | { amount: number; id: string; kind: "resource" }
  /** Depends on the player's age or on the events that run: see `RewardData.dynamic`. */
  | { amount: number; id: string; kind: "dynamic" }
  /** One of the options, picked by chance. */
  | { kind: "chest"; options: Reward[][] }
  | { amount: number; id: string; kind: "kit" }
  | { amount: number; id: string; kind: "equipment" }
  | { amount: number; kind: "expansions" }
  | { kind: "goods" }
  | { id: string; kind: "hero" }
  | { id: string; kind: "relic" }
  /** Anything else, by its id or type. */
  | { id: string; kind: "other" };

/**
 * What a dynamic reward is from an age on ("age.BronzeAge"), during an event ("event.Winter_2"), in
 * a Treasure Hunt difficulty ("tier.4", 0-based), or otherwise ("default").
 */
export type DynamicCase = [when: string, rewards: Reward[]];

/** A portal (heroes) or an excavation site (relics). */
export interface Portal {
  /** The resource it costs, such as "rift_token_common" (Antimatter). */
  cost: string;
  name: string;
  /** [stars, chance in percent], before promotions. */
  odds: [stars: number, percent: number][];
  /** Within how many pulls a 5-star is certain; null without a pity mechanic. */
  pity: number | null;
}

export interface RewardData {
  /** In game order, the first ages first. */
  ages: string[];
  dynamic: Record<string, DynamicCase[]>;
  kits: Record<string, string>;
  portals: Record<string, Portal>;
  /** Names of relics by relic id, and by the id of a reward that grants one. */
  relics: Record<string, string>;
  /** [singular, plural] or [name]. */
  resources: Record<string, string[]>;
}
