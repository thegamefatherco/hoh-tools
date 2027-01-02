/** Resources with a limit, written by `scripts/extract/resources.ts`. Ids drop their "resource." prefix. */

/**
 * - `refill`: grows over time up to its limit ("pvp_energy").
 * - `daily`: grows once a day, at midnight UTC.
 * - `storage`: collected from buildings, which stop giving at the limit ("coins").
 * - `cap`: nothing more can be owned ("negotiation_wildcard").
 */
export type LimitKind = "cap" | "daily" | "refill" | "storage";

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
  resources: LimitedResource[];
}
