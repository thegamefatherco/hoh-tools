import type { StoredGameCities } from "@hoh-tools/city-layout/game-snapshot";
import { useEffect, useState } from "react";

import { asGameCities, GAME_CITIES_KEY } from "@/lib/game-cities";

/** The cities read from the game, kept up to date while the player plays. */
export const useGameCities = (): StoredGameCities => {
  const [cities, setCities] = useState<StoredGameCities>({});

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const value = await storage.getItem(GAME_CITIES_KEY);
        if (isActive) {
          setCities(asGameCities(value));
        }
      } catch {
        // Storage is unavailable: the optimizer works without game data.
      }
    };
    void load();
    const unwatch = storage.watch(GAME_CITIES_KEY, (value) => {
      setCities(asGameCities(value));
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, []);

  return cities;
};
