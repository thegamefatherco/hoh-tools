import { useEffect } from "react";

import { toolById } from "./tools";
import type { Tool } from "./tools";

const STORAGE_KEY = "hoh-tools.extension.tool";

/** The tool that was open last, in the panel or a tab. */
export const loadLastTool = (): Tool => {
  try {
    return toolById(localStorage.getItem(STORAGE_KEY));
  } catch {
    return toolById(null);
  }
};

/** Remembers the open tool and names the page after it. */
export const useLastTool = (tool: Tool): void => {
  useEffect(() => {
    document.title = `${tool.label} · HoH Tools`;
    try {
      localStorage.setItem(STORAGE_KEY, tool.id);
    } catch {
      // Storage is unavailable: the panel opens on the default tool next time.
    }
  }, [tool]);
};
