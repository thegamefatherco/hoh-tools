import { HuntPlanner } from "@hoh-tools/equipment-ui/hunt-planner";

import { useGameEquipment } from "@/hooks/use-game-equipment";
import { useGameHunts } from "@/hooks/use-game-hunts";
import { joinLoadables } from "@/lib/loadable";

import { NotReady } from "./not-ready";
import { TEAM_TOOL_ID, useOpenTool } from "./tool-navigation";

export const HuntTool = () => {
  const equipment = useGameEquipment();
  const hunts = useGameHunts();
  const openTool = useOpenTool();
  const data = joinLoadables({ equipment, hunts });
  return data.status === "ready" ? (
    <HuntPlanner
      hunts={data.value.hunts}
      onOpenTeam={() => {
        openTool(TEAM_TOOL_ID);
      }}
      snapshots={data.value.equipment}
    />
  ) : (
    <NotReady
      onRetry={() => {
        equipment.handleRetry();
        hunts.handleRetry();
      }}
      state={data}
      title="Could not read your heroes and your hunt"
    />
  );
};
