import { useEffect, useState } from "react";

import { asStoredHunts, GAME_HUNTS_KEY } from "@/lib/save-hunt";
import type { StoredHunts } from "@/lib/save-hunt";

/** Treasure Hunt progress read from the game, per server. */
export const useGameHunts = (): StoredHunts => {
  const [hunts, setHunts] = useState<StoredHunts>({});

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const value = await storage.getItem(GAME_HUNTS_KEY);
        if (isActive) {
          setHunts(asStoredHunts(value));
        }
      } catch {
        // Storage is unavailable: the planner starts at the first battle.
      }
    };
    void load();
    const unwatch = storage.watch(GAME_HUNTS_KEY, (value) => {
      setHunts(asStoredHunts(value));
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, []);

  return hunts;
};
