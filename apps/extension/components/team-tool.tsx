import { TeamOptimizer } from "@hoh-tools/equipment-ui/team-optimizer";

import { useGameEquipment } from "@/hooks/use-game-equipment";

export const TeamTool = () => {
  const snapshots = useGameEquipment();
  return <TeamOptimizer snapshots={snapshots} />;
};
