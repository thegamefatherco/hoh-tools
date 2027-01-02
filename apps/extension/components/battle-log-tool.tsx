import { BattleLog } from "@hoh-tools/battle-log-ui/battle-log";

import { useBattles } from "@/hooks/use-battles";
import {
  deleteBattles,
  loadDetails,
  pinBattle,
} from "@/lib/battles/battle-store";

import { NotReady } from "./not-ready";
import { reportSave } from "./report-save";

export const BattleLogTool = () => {
  const battles = useBattles();
  return battles.status === "ready" ? (
    <BattleLog
      battles={battles.value}
      loadDetails={loadDetails}
      onDelete={(ids) => {
        void reportSave(deleteBattles(ids), "Could not delete the battle.");
      }}
      onPin={(id, isPinned) => {
        void reportSave(
          pinBattle(id, isPinned),
          isPinned ? "Could not pin the battle." : "Could not unpin the battle."
        );
      }}
    />
  ) : (
    <NotReady
      onRetry={battles.handleRetry}
      state={battles}
      title="Could not read your battles"
    />
  );
};
