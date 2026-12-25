import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { followColorScheme } from "@/components/color-scheme";
import { ToolShell } from "@/components/tool-shell";

import "./style.css";

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("The side panel page has no #root element");
}

followColorScheme();
createRoot(root).render(
  <StrictMode>
    <ToolShell mode="panel" />
  </StrictMode>
);
