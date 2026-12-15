import { HuntPlanner } from "@hoh-tools/equipment-ui/hunt-planner";

import { useGameEquipment } from "@/hooks/use-game-equipment";
import { useGameHunts } from "@/hooks/use-game-hunts";

import { TEAM_TOOL_ID, useOpenTool } from "./tool-navigation";

export const HuntTool = () => {
  const snapshots = useGameEquipment();
  const hunts = useGameHunts();
  const openTool = useOpenTool();
  return (
    <HuntPlanner
      hunts={hunts}
      onOpenTeam={() => {
        openTool(TEAM_TOOL_ID);
      }}
      snapshots={snapshots}
    />
  );
};
