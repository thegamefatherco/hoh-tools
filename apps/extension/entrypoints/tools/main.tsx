import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ToolShell } from "@/components/tool-shell";

import "../sidepanel/style.css";

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("The tools page has no #root element");
}

createRoot(root).render(
  <StrictMode>
    <ToolShell mode="tab" />
  </StrictMode>
);
