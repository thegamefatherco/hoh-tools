/** The city layout optimizer's game data, extracted by scripts/extract/city-layout.ts. */
import gamedataJson from "./data.json" with { type: "json" };
import type { GameData } from "./types.ts";

export { AGE_IDS, AGE_LABELS } from "./ages.ts";
export type * from "./types.ts";

// The JSON import widens the compact tuples to arrays; the extractor guarantees the shape.
export const GAME_DATA = gamedataJson as unknown as GameData;
