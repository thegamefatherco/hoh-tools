import { BattleLog } from "@hoh-tools/battle-log-ui/battle-log";

import { useBattles } from "@/hooks/use-battles";
import {
  deleteBattles,
  loadDetails,
  pinBattle,
} from "@/lib/battles/battle-store";

const attempt = async (change: Promise<void>): Promise<void> => {
  try {
    await change;
  } catch (error) {
    console.error("[hoh-tools] Could not change the battle log", error);
  }
};

export const BattleLogTool = () => {
  const battles = useBattles();
  // Nothing to show yet: "No battles yet" would flash before the battles.
  return battles === undefined ? null : (
    <BattleLog
      battles={battles}
      loadDetails={loadDetails}
      onDelete={(ids) => {
        void attempt(deleteBattles(ids));
      }}
      onPin={(id, isPinned) => {
        void attempt(pinBattle(id, isPinned));
      }}
    />
  );
};
