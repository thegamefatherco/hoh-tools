/** The team optimizer's battle data, extracted by scripts/extract/battles.ts. */
import battlesJson from "./data.json" with { type: "json" };
import type { BattleData } from "./types.ts";

export type * from "./types.ts";

// The JSON import widens the literal unions; the extractor guarantees the shape.
export const BATTLE_DATA = battlesJson as unknown as BattleData;
