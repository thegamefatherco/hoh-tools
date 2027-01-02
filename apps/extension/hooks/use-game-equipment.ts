import type { StoredSource } from "@/lib/loadable";
import { asStoredEquipment, GAME_EQUIPMENT_KEY } from "@/lib/save-equipment";
import type { StoredEquipment } from "@/lib/save-equipment";

import { useStored } from "./use-stored";
import type { Stored } from "./use-stored";

const SOURCE: StoredSource<StoredEquipment> = {
  label: "the equipment",
  read: async () =>
    asStoredEquipment(await storage.getItem(GAME_EQUIPMENT_KEY)),
  watch: (onValue) =>
    storage.watch(GAME_EQUIPMENT_KEY, (value) => {
      onValue(asStoredEquipment(value));
    }),
};

/** Equipment and heroes read from the game, per server, kept current as the game plays. */
export const useGameEquipment = (): Stored<StoredEquipment> =>
  useStored(SOURCE);
