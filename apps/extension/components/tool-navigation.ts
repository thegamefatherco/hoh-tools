import { createContext, use } from "react";

export const EVENTS_TOOL_ID = "events";
export const TEAM_TOOL_ID = "team";

/** Switches the panel to the tool with an id; the shell provides it to the tool it shows. */
export const ToolNavigation = createContext<(toolId: string) => void>(() => {
  // Outside the shell there is nothing to switch.
});

export const useOpenTool = (): ((toolId: string) => void) =>
  use(ToolNavigation);
