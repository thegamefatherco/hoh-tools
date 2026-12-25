import { useEffect, useState } from "react";

import { asStoredEvents, GAME_EVENTS_KEY } from "@/lib/save-events";
import type { StoredEvents } from "@/lib/save-events";

/** The game's events, per server, kept current as the game plays. */
export const useGameEvents = (): StoredEvents => {
  const [events, setEvents] = useState<StoredEvents>({});

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const value = await storage.getItem(GAME_EVENTS_KEY);
        if (isActive) {
          setEvents(asStoredEvents(value));
        }
      } catch {
        // Storage is unavailable: the calendar shows its empty state.
      }
    };
    void load();
    const unwatch = storage.watch(GAME_EVENTS_KEY, (value) => {
      setEvents(asStoredEvents(value));
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, []);

  return events;
};
