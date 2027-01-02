import type { Side } from "@hoh-tools/battle-log/replay-stats";
import { cn } from "@hoh-tools/ui/lib/utils";

const PERCENT = 100;

/** A thin bar for a share from 0 to 1, in the colour of a side. The number stands next to it. */
export const ShareBar = ({
  className,
  share,
  side,
}: {
  className?: string;
  share: number;
  side: Side;
}) => (
  <span aria-hidden className={cn("bg-muted block h-1.5", className)}>
    <span
      className={cn(
        "block h-full",
        side === "own" ? "bg-battle-own" : "bg-battle-enemy"
      )}
      style={{ width: `${Math.min(1, Math.max(0, share)) * PERCENT}%` }}
    />
  </span>
);
