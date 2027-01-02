import {
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  Handshake,
  Map as MapIcon,
  Shield,
  Swords,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";

import { EVENTS_TOOL_ID, TEAM_TOOL_ID } from "./tool-navigation";

export interface Tool {
  component: LazyExoticComponent<ComponentType>;
  /** One short line: the side panel is narrow. */
  description: string;
  icon: LucideIcon;
  id: string;
  label: string;
}

export interface ToolGroup {
  label: string;
  tools: readonly Tool[];
}

/** The tools by what they are about, in the order of both menus. */
export const TOOL_GROUPS: readonly ToolGroup[] = [
  {
    label: "Heroes",
    tools: [
      {
        component: lazy(async () => {
          const { EquipmentTool } = await import("./equipment-tool");
          return { default: EquipmentTool };
        }),
        description: "Sort your gear, find the best builds",
        icon: Shield,
        id: "equipment",
        label: "Equipment advisor",
      },
      {
        component: lazy(async () => {
          const { TeamTool } = await import("./team-tool");
          return { default: TeamTool };
        }),
        description: "The best team and gear for a battle",
        icon: Users,
        id: TEAM_TOOL_ID,
        label: "Team optimizer",
      },
      {
        component: lazy(async () => {
          const { BuildsTool } = await import("./builds-tool");
          return { default: BuildsTool };
        }),
        description: "Write and share hero guides",
        icon: BookOpen,
        id: "builds",
        label: "Builds",
      },
    ],
  },
  {
    label: "Treasure Hunt",
    tools: [
      {
        component: lazy(async () => {
          const { HuntTool } = await import("./hunt-tool");
          return { default: HuntTool };
        }),
        description: "A team for every battle of the hunt",
        icon: MapIcon,
        id: "treasure-hunt",
        label: "Treasure Hunt planner",
      },
      {
        component: lazy(async () => {
          const { NegotiationTool } = await import("./negotiation-tool");
          return { default: NegotiationTool };
        }),
        description: "The best placement every turn",
        icon: Handshake,
        id: "negotiation",
        label: "Negotiation solver",
      },
    ],
  },
  {
    label: "City & world",
    tools: [
      {
        component: lazy(async () => {
          const { CityLayoutTool } = await import("./city-layout-tool");
          return { default: CityLayoutTool };
        }),
        description: "Place buildings where culture pays off",
        icon: Building2,
        id: "city-layout",
        label: "City layout optimizer",
      },
      {
        component: lazy(async () => {
          const { EventsTool } = await import("./events-tool");
          return { default: EventsTool };
        }),
        description: "Running and upcoming events",
        icon: CalendarDays,
        id: EVENTS_TOOL_ID,
        label: "Event calendar",
      },
      {
        component: lazy(async () => {
          const { BattleLogTool } = await import("./battle-log-tool");
          return { default: BattleLogTool };
        }),
        description: "Replays and statistics of your battles",
        icon: Swords,
        id: "battle-log",
        label: "Battle log",
      },
      {
        component: lazy(async () => {
          const { AlertsTool } = await import("./alerts-tool");
          return { default: AlertsTool };
        }),
        description: "Notifications while the game is closed",
        icon: Bell,
        id: "alerts",
        label: "Alerts",
      },
    ],
  },
];

const TOOLS = TOOL_GROUPS.flatMap(({ tools }) => tools);

/** What opens the first time: it needs nothing from the game. */
const DEFAULT_TOOL_ID = "negotiation";

export const toolById = (id: string | null | undefined): Tool => {
  const tool =
    TOOLS.find((entry) => entry.id === id) ??
    TOOLS.find((entry) => entry.id === DEFAULT_TOOL_ID);
  if (tool === undefined) {
    throw new Error("The default tool is not in the list");
  }
  return tool;
};
