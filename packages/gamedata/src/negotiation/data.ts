/** The negotiation solver's game data, extracted by scripts/extract/negotiation.ts. */
import gamedataJson from "./data.json" with { type: "json" };
import type { GameData } from "./types.ts";

export { AGE_COUNT, AGE_IDS, AGE_LABELS, ageIndexOf, shortId } from "./ages.ts";
export type * from "./types.ts";

// The JSON import widens the compact tuples to arrays; the extractor guarantees the shape.
export const GAME_DATA = gamedataJson as unknown as GameData;
