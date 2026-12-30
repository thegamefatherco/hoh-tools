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
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { ChevronDown, ExternalLink, LoaderCircle } from "lucide-react";
import { Suspense, useEffect, useState } from "react";

import { ToolNavigation } from "./tool-navigation";
import { TOOLS, toolById } from "./tools";

const STORAGE_KEY = "hoh-tools.extension.tool";

/** "panel": the side panel (or Firefox sidebar); "tab": a full browser tab. */
export type ShellMode = "panel" | "tab";

const toolFromHash = (): string => location.hash.replace(/^#/u, "");

const loadToolId = (mode: ShellMode): string => {
  if (mode === "tab" && toolFromHash() !== "") {
    return toolById(toolFromHash()).id;
  }
  try {
    return toolById(localStorage.getItem(STORAGE_KEY)).id;
  } catch {
    return toolById(null).id;
  }
};

const saveToolId = (id: string): void => {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage is unavailable: the panel opens on the default tool next time.
  }
};

const openInTab = (id: string): void => {
  void browser.tabs.create({
    url: browser.runtime.getURL(`/tools.html#${id}`),
  });
};

const Loading = () => (
  <div className="text-muted-foreground flex items-center justify-center gap-2 p-8 text-xs">
    <LoaderCircle
      aria-hidden
      className="size-4 animate-spin motion-reduce:animate-none"
    />
    Loading…
  </div>
);

/** The tool menu and the selected tool. */
export const ToolShell = ({ mode }: { mode: ShellMode }) => {
  const [toolId, setToolId] = useState(() => loadToolId(mode));
  const tool = toolById(toolId);
  const Tool = tool.component;

  useEffect(() => {
    saveToolId(tool.id);
    document.title = `${tool.label} · HoH Tools`;
    if (mode === "tab") {
      history.replaceState(null, "", `#${tool.id}`);
    }
  }, [mode, tool]);

  useEffect(() => {
    if (mode !== "tab") {
      return;
    }
    const onHashChange = (): void => {
      setToolId(toolById(toolFromHash()).id);
    };
    addEventListener("hashchange", onHashChange);
    return () => {
      removeEventListener("hashchange", onHashChange);
    };
  }, [mode]);

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
      <header className="border-border flex items-center gap-2 border-b px-2 py-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button className="font-semibold" size="sm" variant="ghost" />
            }
          >
            {tool.label}
            <ChevronDown aria-hidden data-icon="inline-end" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-72">
            <DropdownMenuGroup>
              <DropdownMenuLabel>HoH Tools</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                onValueChange={(value: string) => {
                  setToolId(toolById(value).id);
                }}
                value={tool.id}
              >
                {TOOLS.map((entry) => (
                  <DropdownMenuRadioItem key={entry.id} value={entry.id}>
                    <span className="grid gap-0.5">
                      <span className="font-medium">{entry.label}</span>
                      <span className="text-muted-foreground">
                        {entry.description}
                      </span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {mode === "panel" ? (
          <Button
            aria-label={`Open ${tool.label} in a tab`}
            className="ml-auto"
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
        ) : null}
      </header>
      {/* Keyed, so every tool opens at its top. A size container: a tool can fill it with 100cqh. */}
      <ScrollArea key={tool.id} viewportClassName="[container-type:size]">
        <main>
          <ToolNavigation value={setToolId}>
            <Suspense fallback={<Loading />}>
              <Tool />
            </Suspense>
          </ToolNavigation>
        </main>
      </ScrollArea>
    </div>
  );
};
