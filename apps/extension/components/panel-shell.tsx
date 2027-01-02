import { Button } from "@hoh-tools/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useState } from "react";

import { loadLastTool, useLastTool } from "./last-tool";
import { ToolView } from "./tool-view";
import { TOOL_GROUPS, toolById } from "./tools";
import type { Tool } from "./tools";

const openInTab = (id: string): void => {
  void browser.tabs.create({
    url: browser.runtime.getURL(`/tools.html#${id}`),
  });
};

/** A menu rather than a sidebar: the panel has no width to spare. */
const ToolMenu = ({
  onPick,
  tool,
}: {
  onPick: (toolId: string) => void;
  tool: Tool;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={<Button className="font-semibold" size="sm" variant="ghost" />}
    >
      <tool.icon aria-hidden data-icon="inline-start" />
      {tool.label}
      <ChevronDown aria-hidden data-icon="inline-end" />
    </DropdownMenuTrigger>
    <DropdownMenuContent className="w-80 max-w-[calc(100vw-1rem)]">
      {TOOL_GROUPS.map(({ label, tools }) => (
        <DropdownMenuGroup key={label}>
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup onValueChange={onPick} value={tool.id}>
            {tools.map((entry) => (
              <DropdownMenuRadioItem
                closeOnClick
                key={entry.id}
                value={entry.id}
              >
                <entry.icon aria-hidden />
                <span className="grid min-w-0">
                  <span className="font-medium">{entry.label}</span>
                  <span className="text-muted-foreground truncate">
                    {entry.description}
                  </span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

/** The side panel (or Firefox sidebar): the tool menu above the open tool. */
export const PanelShell = () => {
  const [tool, setTool] = useState(loadLastTool);
  useLastTool(tool);
  const open = (toolId: string): void => {
    setTool(toolById(toolId));
  };
  return (
    <div className="flex h-dvh flex-col" data-shell="panel">
      <header className="flex items-center justify-between gap-2 border-b px-2 py-1.5">
        <ToolMenu onPick={open} tool={tool} />
        <Button
          aria-label={`Open ${tool.label} in a tab`}
          onClick={() => {
            openInTab(tool.id);
          }}
          size="sm"
          title="Open in a tab"
          variant="ghost"
        >
          <ExternalLink aria-hidden data-icon="inline-start" />
          Open in tab
        </Button>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        <ToolView onOpenTool={open} tool={tool} />
      </main>
    </div>
  );
};
