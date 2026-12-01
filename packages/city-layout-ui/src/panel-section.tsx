import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** A collapsible sidebar section with a title and a short status on the right. */
export const PanelSection = ({
  children,
  meta,
  title,
}: {
  children: ReactNode;
  meta?: ReactNode;
  title: string;
}) => (
  <Collapsible className="border-border bg-card border" defaultOpen>
    <CollapsibleTrigger className="group hover:bg-muted focus-visible:ring-ring/50 flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium outline-none focus-visible:ring-2">
      <span>{title}</span>
      {meta === undefined ? null : (
        <span className="text-muted-foreground ml-auto font-normal tabular-nums">
          {meta}
        </span>
      )}
      <ChevronDown
        aria-hidden
        className="text-muted-foreground size-4 shrink-0 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
      />
    </CollapsibleTrigger>
    <CollapsibleContent className="border-border grid gap-3 border-t p-3">
      {children}
    </CollapsibleContent>
  </Collapsible>
);

/** A labelled form field. */
export const Field = ({
  children,
  id,
  label,
}: {
  children: ReactNode;
  id: string;
  label: ReactNode;
}) => (
  <div className="grid min-w-0 gap-1.5">
    <label className="text-muted-foreground text-xs" htmlFor={id}>
      {label}
    </label>
    {children}
  </div>
);
