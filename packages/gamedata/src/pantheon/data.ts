/** The Pantheon tree of every hero class, extracted by scripts/extract/pantheon.ts. */
import pantheonJson from "./data.json" with { type: "json" };
import type { PantheonData } from "./types.ts";

export type * from "./types.ts";

// The JSON import widens the literal unions; the extractor guarantees the shape.
export const PANTHEON_DATA = pantheonJson as unknown as PantheonData;
