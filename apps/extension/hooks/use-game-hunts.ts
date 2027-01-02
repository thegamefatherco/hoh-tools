import type { StoredSource } from "@/lib/loadable";
import { asStoredHunts, GAME_HUNTS_KEY } from "@/lib/save-hunt";
import type { StoredHunts } from "@/lib/save-hunt";

import { useStored } from "./use-stored";
import type { Stored } from "./use-stored";

const SOURCE: StoredSource<StoredHunts> = {
  label: "the Treasure Hunt progress",
  read: async () => asStoredHunts(await storage.getItem(GAME_HUNTS_KEY)),
  watch: (onValue) =>
    storage.watch(GAME_HUNTS_KEY, (value) => {
      onValue(asStoredHunts(value));
    }),
};

/** Treasure Hunt progress read from the game, per server. */
export const useGameHunts = (): Stored<StoredHunts> => useStored(SOURCE);
