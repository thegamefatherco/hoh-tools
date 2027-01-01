/** Game data written by `scripts/extract/relics.ts`. Ids drop their type prefix ("Mjolnir"). */

/** One step of a relic: levels 1 to 11, then the transcendences of level 11. */
export interface RelicStep {
  /** What the relic does at this step, as plain text. */
  ability: string;
  /** Copies of the same relic consumed to reach the next step. */
  copies: number;
  /** Relic Dust paid to reach the next step. */
  dust: number;
  level: number;
  /** 0 until the relic is transcended. */
  transcendence: number;
}

export interface RelicDef {
  /** The only hero class that can wear it ("Healer"), or null for every class. */
  class: string | null;
  id: string;
  name: string;
  /** 4 Epic, 5 Legendary. */
  rarity: number;
  steps: RelicStep[];
}

export interface RelicData {
  relics: RelicDef[];
  /** Game data version the exports come from. */
  version: string;
}
