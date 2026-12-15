import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";

import { TEAM_TOOL_ID } from "./tool-navigation";

export interface Tool {
  component: LazyExoticComponent<ComponentType>;
  description: string;
  id: string;
  label: string;
}

/**
 * Every tool in the menu. Each one loads on demand, so opening the panel doesn't load the
 * code and data of the others. Add a tool here to put it in the menu.
 */
export const TOOLS: readonly Tool[] = [
  {
    component: lazy(async () => {
      const { NegotiationTool } = await import("./negotiation-tool");
      return { default: NegotiationTool };
    }),
    description: "Treasure Hunt negotiations: the best placement every turn.",
    id: "negotiation",
    label: "Negotiation solver",
  },
  {
    component: lazy(async () => {
      const { CityLayoutTool } = await import("./city-layout-tool");
      return { default: CityLayoutTool };
    }),
    description: "Place buildings where culture boosts what you care about.",
    id: "city-layout",
    label: "City layout optimizer",
  },
  {
    component: lazy(async () => {
      const { EquipmentTool } = await import("./equipment-tool");
      return { default: EquipmentTool };
    }),
    description: "Sort your equipment and find each hero's best builds.",
    id: "equipment",
    label: "Equipment advisor",
  },
  {
    component: lazy(async () => {
      const { TeamTool } = await import("./team-tool");
      return { default: TeamTool };
    }),
    description: "Find and gear the best team for one battle.",
    id: TEAM_TOOL_ID,
    label: "Team optimizer",
  },
  {
    component: lazy(async () => {
      const { HuntTool } = await import("./hunt-tool");
      return { default: HuntTool };
    }),
    description: "A team for every Treasure Hunt battle, around Exhaustion.",
    id: "treasure-hunt",
    label: "Treasure Hunt planner",
  },
];

const [DEFAULT_TOOL] = TOOLS;

export const toolById = (id: string | null | undefined): Tool =>
  TOOLS.find((tool) => tool.id === id) ?? DEFAULT_TOOL;
