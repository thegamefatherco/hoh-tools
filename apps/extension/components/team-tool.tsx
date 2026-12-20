import { TeamOptimizer } from "@hoh-tools/equipment-ui/team-optimizer";

import { useGameEquipment } from "@/hooks/use-game-equipment";
import { gameActions } from "@/lib/game-actions";

export const TeamTool = () => {
  const snapshots = useGameEquipment();
  return <TeamOptimizer actions={gameActions} snapshots={snapshots} />;
};
