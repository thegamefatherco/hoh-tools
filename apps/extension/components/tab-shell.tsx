import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@hoh-tools/ui/components/sidebar";
import { TooltipProvider } from "@hoh-tools/ui/components/tooltip";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { ComponentProps, CSSProperties } from "react";

import { loadLastTool, useLastTool } from "./last-tool";
import { ToolView } from "./tool-view";
import { TOOL_GROUPS, toolById } from "./tools";
import type { Tool } from "./tools";

/** Fits the longest name of a tool: the tables need the rest. */
const SIDEBAR_SIZE = { "--sidebar-width": "12.5rem" } as CSSProperties;
const SIDEBAR_KEY = "hoh-tools.extension.sidebar";
const COLLAPSED = "collapsed";

const loadIsOpen = (): boolean => {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== COLLAPSED;
  } catch {
    return true;
  }
};

const saveIsOpen = (isOpen: boolean): void => {
  try {
    localStorage.setItem(SIDEBAR_KEY, isOpen ? "open" : COLLAPSED);
  } catch {
    // Storage is unavailable: the sidebar is open again next time.
  }
};

const toolFromHash = (): string => location.hash.replace(/^#/u, "");

const watchHash = (onChange: () => void): (() => void) => {
  addEventListener("hashchange", onChange);
  return () => {
    removeEventListener("hashchange", onChange);
  };
};

/** Goes through the address, so that the browser's Back button returns to the tool before. */
const openTool = (toolId: string): void => {
  location.hash = toolId;
};

/** A link, so that a tool can also be opened in another tab. */
const ToolLink = ({
  children,
  toolId,
  ...props
}: ComponentProps<"a"> & { toolId: string }) => (
  <a {...props} href={`#${toolId}`}>
    {children}
  </a>
);

const ToolLinks = ({ tool }: { tool: Tool }) => {
  const { setOpenMobile } = useSidebar();
  return TOOL_GROUPS.map(({ label, tools }) => (
    <SidebarGroup key={label}>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu aria-label={label}>
          {tools.map((entry) => (
            <SidebarMenuItem key={entry.id}>
              <SidebarMenuButton
                aria-current={entry.id === tool.id ? "page" : undefined}
                isActive={entry.id === tool.id}
                onClick={() => {
                  setOpenMobile(false);
                }}
                render={<ToolLink toolId={entry.id} />}
                tooltip={entry.label}
              >
                <entry.icon aria-hidden />
                <span>{entry.label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
};

/** A full browser tab: every tool one click away, next to the open one. */
export const TabShell = () => {
  const [isOpen, setIsOpen] = useState(loadIsOpen);
  const hash = useSyncExternalStore(watchHash, toolFromHash);
  const tool = hash === "" ? loadLastTool() : toolById(hash);
  useLastTool(tool);
  useEffect(() => {
    // An address without a tool, or with one that doesn't exist.
    if (toolFromHash() !== tool.id) {
      history.replaceState(null, "", `#${tool.id}`);
    }
  }, [tool]);

  return (
    <TooltipProvider>
      <SidebarProvider
        className="h-dvh min-h-0"
        data-shell="tab"
        onOpenChange={(next) => {
          setIsOpen(next);
          saveIsOpen(next);
        }}
        open={isOpen}
        style={SIDEBAR_SIZE}
      >
        <Sidebar collapsible="icon">
          <SidebarHeader className="flex-row items-center justify-between">
            <span className="px-2 font-semibold group-data-[collapsible=icon]:hidden">
              HoH Tools
            </span>
            <SidebarTrigger />
          </SidebarHeader>
          <SidebarContent>
            <nav aria-label="Tools">
              <ToolLinks tool={tool} />
            </nav>
          </SidebarContent>
        </Sidebar>
        <SidebarInset className="min-w-0">
          {/* A narrow window hides the sidebar behind this button. */}
          <div className="flex items-center gap-2 border-b px-2 py-1.5 md:hidden">
            <SidebarTrigger />
            <span className="text-xs font-semibold">HoH Tools</span>
          </div>
          <ToolView onOpenTool={openTool} tool={tool} />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
};
