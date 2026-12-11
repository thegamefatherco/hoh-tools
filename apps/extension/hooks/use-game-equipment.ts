import { useEffect, useState } from "react";

import { asStoredEquipment, GAME_EQUIPMENT_KEY } from "@/lib/save-equipment";
import type { StoredEquipment } from "@/lib/save-equipment";

/** Equipment and heroes read from the game, per server, kept current as the game plays. */
export const useGameEquipment = (): StoredEquipment => {
  const [equipment, setEquipment] = useState<StoredEquipment>({});

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const value = await storage.getItem(GAME_EQUIPMENT_KEY);
        if (isActive) {
          setEquipment(asStoredEquipment(value));
        }
      } catch {
        // Storage is unavailable: the advisor shows its empty state.
      }
    };
    void load();
    const unwatch = storage.watch(GAME_EQUIPMENT_KEY, (value) => {
      setEquipment(asStoredEquipment(value));
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, []);

  return equipment;
};
