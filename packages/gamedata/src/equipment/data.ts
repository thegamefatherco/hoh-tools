/** The equipment advisor's game data, extracted by scripts/extract/equipment.ts. */
import gamedataJson from "./data.json" with { type: "json" };
import type { GameData } from "./types.ts";

export { GROWTH_STATS, HERO_COLORS } from "./types.ts";
export type * from "./types.ts";

// The JSON import widens the literal unions; the extractor guarantees the shape.
export const GAME_DATA = gamedataJson as unknown as GameData;
