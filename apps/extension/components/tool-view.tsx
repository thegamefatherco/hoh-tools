import { LoadingState } from "@hoh-tools/ui/components/load-state";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { Toaster } from "@hoh-tools/ui/components/sonner";
import { Suspense } from "react";

import { ToolNavigation } from "./tool-navigation";
import type { Tool } from "./tools";

/** The open tool, scrolling under what the shell keeps in view. */
export const ToolView = ({
  onOpenTool,
  tool,
}: {
  onOpenTool: (toolId: string) => void;
  tool: Tool;
}) => {
  const Component = tool.component;
  return (
    <>
      {/* Keyed, so every tool opens at its top. A size container: a tool can fill it with 100cqh. */}
      <ScrollArea
        className="flex-1"
        key={tool.id}
        viewportClassName="[container-type:size]"
      >
        <ToolNavigation value={onOpenTool}>
          <Suspense fallback={<LoadingState />}>
            <Component />
          </Suspense>
        </ToolNavigation>
      </ScrollArea>
      <Toaster position="bottom-center" richColors theme="dark" />
    </>
  );
};
