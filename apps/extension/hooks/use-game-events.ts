import type { StoredSource } from "@/lib/loadable";
import { asStoredEvents, GAME_EVENTS_KEY } from "@/lib/save-events";
import type { StoredEvents } from "@/lib/save-events";

import { useStored } from "./use-stored";
import type { Stored } from "./use-stored";

const SOURCE: StoredSource<StoredEvents> = {
  label: "the events",
  read: async () => asStoredEvents(await storage.getItem(GAME_EVENTS_KEY)),
  watch: (onValue) =>
    storage.watch(GAME_EVENTS_KEY, (value) => {
      onValue(asStoredEvents(value));
    }),
};

/** The game's events, per server, kept current as the game plays. */
export const useGameEvents = (): Stored<StoredEvents> => useStored(SOURCE);
