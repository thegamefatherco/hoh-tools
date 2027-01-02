import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";

import { EVENTS_TOOL_ID, TEAM_TOOL_ID } from "./tool-navigation";

export interface Tool {
  component: LazyExoticComponent<ComponentType>;
  description: string;
  id: string;
  label: string;
}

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
      const { BuildsTool } = await import("./builds-tool");
      return { default: BuildsTool };
    }),
    description: "Write and share your own builds and guides for any hero.",
    id: "builds",
    label: "Builds",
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
  {
    component: lazy(async () => {
      const { BattleLogTool } = await import("./battle-log-tool");
      return { default: BattleLogTool };
    }),
    description: "Replays and statistics of the battles you fight.",
    id: "battle-log",
    label: "Battle log",
  },
  {
    component: lazy(async () => {
      const { EventsTool } = await import("./events-tool");
      return { default: EventsTool };
    }),
    description: "Every running and upcoming event on a timeline.",
    id: EVENTS_TOOL_ID,
    label: "Event calendar",
  },
  {
    component: lazy(async () => {
      const { AlertsTool } = await import("./alerts-tool");
      return { default: AlertsTool };
    }),
    description: "Notifications for resources, builds, productions and events.",
    id: "alerts",
    label: "Alerts",
  },
];

const [DEFAULT_TOOL] = TOOLS;

export const toolById = (id: string | null | undefined): Tool =>
  TOOLS.find((tool) => tool.id === id) ?? DEFAULT_TOOL;
