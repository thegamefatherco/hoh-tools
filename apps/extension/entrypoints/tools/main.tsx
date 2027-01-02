import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { TabShell } from "@/components/tab-shell";

import "../sidepanel/style.css";

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("The tools page has no #root element");
}

createRoot(root).render(
  <StrictMode>
    <TabShell />
  </StrictMode>
);
