/** Every relic with its levels and costs, extracted by scripts/extract/relics.ts. */
import relicsJson from "./data.json" with { type: "json" };
import type { RelicData } from "./types.ts";

export type * from "./types.ts";

export const RELIC_DATA: RelicData = relicsJson;
