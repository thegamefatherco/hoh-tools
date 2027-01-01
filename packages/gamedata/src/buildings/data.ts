/** Names of buildings and their goods, extracted by scripts/extract/buildings.ts. */
import buildingsJson from "./data.json" with { type: "json" };
import type { BuildingData } from "./types.ts";

export type * from "./types.ts";

// Via `unknown`: the JSON's pairs are typed as arrays, not tuples.
export const BUILDING_DATA = buildingsJson as unknown as BuildingData;
