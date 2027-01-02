import type { BattleSummary } from "@hoh-tools/battle-log/record";

import { listBattles, watchBattles } from "@/lib/battles/battle-store";
import type { StoredSource } from "@/lib/loadable";

import { useStored } from "./use-stored";
import type { Stored } from "./use-stored";

const SOURCE: StoredSource<readonly BattleSummary[]> = {
  label: "the battle log",
  read: listBattles,
  watch: (_onValue, onStale) => watchBattles(onStale),
};

/** The battle log, kept current as the game plays. */
export const useBattles = (): Stored<readonly BattleSummary[]> =>
  useStored(SOURCE);
