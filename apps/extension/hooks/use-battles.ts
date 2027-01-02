import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { useEffect, useState } from "react";

import { listBattles, watchBattles } from "@/lib/battles/battle-store";

/** The battle log, kept current as the game plays; undefined until it has loaded. */
export const useBattles = (): readonly BattleSummary[] | undefined => {
  const [battles, setBattles] = useState<readonly BattleSummary[]>();

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const loaded = await listBattles();
        if (isActive) {
          setBattles(loaded);
        }
      } catch (error) {
        console.error("[hoh-tools] Could not read the battle log", error);
        if (isActive) {
          setBattles([]);
        }
      }
    };
    void load();
    const unwatch = watchBattles(() => {
      void load();
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, []);

  return battles;
};
