/** Game data written by `scripts/extract/pantheon.ts`. Ids drop their type prefix ("layer1_node1_Healer"). */
import type { Calc } from "../equipment/types.ts";

export interface PantheonBoost {
  calc: Calc;
  /** The stat's name in the game. */
  label: string;
  stat: string;
  /** Value by node level, first level first. */
  values: number[];
}

export interface PantheonNode {
  /** What the node does, as plain text; "" for the nodes that only boost stats. */
  ability: string;
  boosts: PantheonBoost[];
  /**
   * The node's own artwork ("relic_fury", or "stat_AttackSpeed" for a stat's icon); null for the
   * plain stat nodes, which show the icon of what they boost.
   */
  icon: string | null;
  id: string;
  maxLevel: number;
  name: string;
}

export interface PantheonLayer {
  /** What each pick or level costs. */
  cost: { amount: number; resource: string };
  /** 1 to 6. */
  index: number;
  /** Most levels the layer's nodes can have together. */
  maxPicks: number;
  /** Least stars the hero needs; 0 for any. */
  minRarity: number;
  /** Nodes needed in the layer before this one. */
  needsBefore: number;
  nodes: PantheonNode[];
}

export interface PantheonData {
  /** Names by resource id ("orichalcum_shard"). */
  resources: Record<string, string>;
  /** The most stars a hero reaches by starring up, for the heroes that can. */
  starUpRarity: Record<string, number>;
  /** The layers by hero class. */
  trees: Record<string, PantheonLayer[]>;
  /** Game data version the exports come from. */
  version: string;
}
