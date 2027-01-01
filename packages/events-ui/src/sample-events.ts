/** The events of the captured startup in packages/gamedata/startup, for tests. */
import { readEventListing } from "@hoh-tools/gamedata/proto/game-events";
import type {
  EventListing,
  GameEvent,
} from "@hoh-tools/gamedata/proto/game-events";

import { encodeStartup } from "../../gamedata/tests/sample-startup.ts";

export const loadSampleListing = async (): Promise<EventListing> =>
  readEventListing(
    await encodeStartup([
      "InGameEventPush",
      "InventoryDTO",
      "RiftPromotionPush",
    ])
  );

export const loadSampleEvents = async (): Promise<GameEvent[]> => {
  const { events } = await loadSampleListing();
  return events;
};
