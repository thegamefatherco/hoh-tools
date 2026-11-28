/**
 * Compact game data extracted from the raw exports by `scripts/build-data.ts`.
 * The shape matches the reference implementation's `data.json`; ids are stripped of their
 * `building.Building_`, `city.City_`, `expansion.Expansion_`, `resource.` and `age.` prefixes.
 */

/** Expansion kind: "" normal, "B" blocker, "C" connector, "L" linked, "D" detached connector. */
export type ExpansionKind = "" | "B" | "C" | "L" | "D";

/** A fixed building placed when the expansion is unlocked: [buildingId, gameX, gameY]. */
export type FixedReward = [string, number, number];

export interface RawExpansion {
  /** Game x of the min corner. */
  x: number;
  y: number;
  /** Key, for example "Capital_12" (the trailing number is the in-game expansion number). */
  n: string;
  r: FixedReward | null;
  t: ExpansionKind;
  /** 1 when the expansion is water. */
  w: 0 | 1;
}

/** [gameX, gameY, width, height, points] */
export type RawCultureArea = [number, number, number, number, number];

export interface RawCity {
  areas: RawCultureArea[];
  exp: RawExpansion[];
  id: string;
  /** Starting expansions: always unlocked. */
  init: string[];
  menu: string[];
  /** Tiles per expansion side. */
  size: number;
}

/** resource -> [ratePerPointPerHour, baseAmount, cycleHours] */
export type RawEffects = Record<string, [number, number, number]>;

/** [resource, amount, cycleHours] */
export type RawRecipe = [string, number, number];

export interface RawBuilding {
  /** Age id ("LateGothicEra"), the city name for city-specific buildings, or "". */
  a: string;
  /** Cities where it can be built. */
  c: string[];
  /** Culture [range, points], or "dyn" when the values are not in the exports. */
  cu?: [number, number] | "dyn";
  ef?: RawEffects;
  /** Single happiness effect (workshops, barracks). */
  f?: number;
  /** Family key, used for limits. */
  g: string | null;
  h: number;
  id: string;
  /** 1 when the building cannot be moved. */
  im?: 1;
  /** Display level. */
  lv: number | null;
  /** Max happiness. */
  m?: number;
  rc?: RawRecipe[];
  t: string;
  w: number;
  /** 1 when the building may only be placed on water. */
  wa?: 1;
}

export interface GameData {
  ages: string[];
  buildings: RawBuilding[];
  cities: RawCity[];
}
