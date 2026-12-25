import { useEffect, useState } from "react";

import {
  asStoredNegotiation,
  GAME_NEGOTIATION_KEY,
} from "@/lib/save-negotiation";
import type { StoredNegotiation } from "@/lib/save-negotiation";

/** An older game is a finished one: it must not take over the solver when the panel opens. */
const MAX_GAME_AGE_MS = 60 * 60 * 1000;

const fresh = (value: unknown): StoredNegotiation | null => {
  const game = asStoredNegotiation(value);
  return game !== null && Date.now() - game.readAt <= MAX_GAME_AGE_MS
    ? game
    : null;
};

/** The negotiation last read from the game, or null when there is no recent one. */
export const useGameNegotiation = (): StoredNegotiation | null => {
  const [game, setGame] = useState<StoredNegotiation | null>(null);

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const value = await storage.getItem(GAME_NEGOTIATION_KEY);
        if (isActive) {
          setGame(fresh(value));
        }
      } catch {
        // Storage is unavailable: the solver is filled in by hand.
      }
    };
    void load();
    const unwatch = storage.watch(GAME_NEGOTIATION_KEY, (value) => {
      setGame(fresh(value));
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, []);

  return game;
};
