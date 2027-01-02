import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Details inside a page part, folded away behind a quiet line of text. */
export const Disclosure = ({
  children,
  contentClassName,
  label,
}: {
  children: ReactNode;
  contentClassName?: string;
  label: ReactNode;
}) => (
  <Collapsible className="text-xs">
    <CollapsibleTrigger className="group text-muted-foreground hover:text-foreground flex items-center gap-1 outline-none focus-visible:underline">
      {label}
      <ChevronDown
        aria-hidden
        className="size-4 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
      />
    </CollapsibleTrigger>
    <CollapsibleContent className={contentClassName}>
      {children}
    </CollapsibleContent>
  </Collapsible>
);
