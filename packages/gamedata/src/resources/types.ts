/** Resources with a limit, written by `scripts/extract/resources.ts`. Ids drop their "resource." prefix. */

/**
 * - `refill`: grows over time up to its limit ("pvp_energy").
 * - `daily`: grows once a day, at midnight UTC.
 * - `storage`: collected from buildings, which stop giving at the limit ("coins").
 * - `cap`: nothing more can be owned (pieces of a special building).
 */
export type LimitKind = "cap" | "daily" | "refill" | "storage";

/**
 * Resources that are alike, to list them together. `hunt` is the Treasure Hunt, `historic` the
 * Historic Battles, `allied` the cities of allied cultures and `buildings` the special ones.
 */
export type ResourceGroup =
  | "allied"
  | "buildings"
  | "events"
  | "historic"
  | "hunt"
  | "pvp"
  | "resources"
  | "stamina";

/** What a wonder changes about a resource, by wonder level (the first entry is level 1). */
export interface WonderBoost {
  /** Added to the limit. */
  limit: number[];
  /** Factor of the time between two refills. */
  pace: number[];
  /** "Capital_TowerOfPisa". */
  wonder: string;
}

export interface LimitedResource {
  group: ResourceGroup;
  id: string;
  kind: LimitKind;
  /** Before rewards, wonders and subscriptions raise it. */
  limit: number;
  name: string;
  /** How much comes per refill, and after how long; only for what grows over time. */
  refill?: { amount: number; everyMs: number };
  /** A subscription benefit that multiplies the limit ("STORAGE_CAPACITY"). */
  subscription?: { benefit: string; factor: number };
  wonderBoost?: WonderBoost;
}

export interface ResourceData {
  /** Those of a group follow each other. */
  resources: LimitedResource[];
}
