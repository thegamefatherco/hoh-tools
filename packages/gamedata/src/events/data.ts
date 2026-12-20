/** The event calendar's names and phases, extracted by scripts/extract/events.ts. */
import eventsJson from "./data.json" with { type: "json" };
import type { EventData } from "./types.ts";

export type * from "./types.ts";

export const EVENT_DATA: EventData = eventsJson;
