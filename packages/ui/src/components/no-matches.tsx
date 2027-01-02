import { Button } from "@hoh-tools/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";
import { X } from "lucide-react";
import type { ReactNode } from "react";

/** Takes a list's place when its filters let nothing through, with the way out. */
export const NoMatches = ({
  children,
  onReset,
}: {
  /** What was looked for: "No hero matches these filters." */
  children: ReactNode;
  onReset: () => void;
}) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>{children}</EmptyTitle>
    </EmptyHeader>
    <EmptyContent>
      <Button onClick={onReset} size="sm" variant="outline">
        <X aria-hidden data-icon="inline-start" />
        Reset filters
      </Button>
    </EmptyContent>
  </Empty>
);
