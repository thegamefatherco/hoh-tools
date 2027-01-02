import { TeamOptimizer } from "@hoh-tools/equipment-ui/team-optimizer";

import { useGameEquipment } from "@/hooks/use-game-equipment";
import { gameActions } from "@/lib/game-actions";

import { NotReady } from "./not-ready";

export const TeamTool = () => {
  const equipment = useGameEquipment();
  return equipment.status === "ready" ? (
    <TeamOptimizer actions={gameActions} snapshots={equipment.value} />
  ) : (
    <NotReady
      onRetry={equipment.handleRetry}
      state={equipment}
      title="Could not read your equipment"
    />
  );
};
