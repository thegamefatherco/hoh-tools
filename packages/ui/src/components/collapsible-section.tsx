import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** A boxed part of a page that folds away, with its title and a short status on the right. */
export const CollapsibleSection = ({
  children,
  defaultOpen = true,
  heading: Heading = "h2",
  meta,
  title,
}: {
  children: ReactNode;
  defaultOpen?: boolean;
  /** The level that fits where it stands. */
  heading?: "h2" | "h3";
  meta?: ReactNode;
  title: string;
}) => (
  <Collapsible className="bg-card border" defaultOpen={defaultOpen}>
    <Heading className="text-sm font-medium">
      <CollapsibleTrigger className="group hover:bg-muted focus-visible:ring-ring/50 flex w-full items-center gap-2 px-3 py-2 text-left outline-none focus-visible:ring-2">
        <span className="mr-auto">{title}</span>
        {meta !== undefined && (
          <span className="text-muted-foreground text-xs font-normal tabular-nums">
            {meta}
          </span>
        )}
        <ChevronDown
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
    </Heading>
    <CollapsibleContent className="grid gap-3 border-t p-3 text-xs">
      {children}
    </CollapsibleContent>
  </Collapsible>
);
