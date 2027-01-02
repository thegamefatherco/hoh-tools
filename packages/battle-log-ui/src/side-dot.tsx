import type { Side } from "@hoh-tools/battle-log/replay-stats";
import { cn } from "@hoh-tools/ui/lib/utils";

/** The colour of a side, next to what is about it. */
export const SideDot = ({
  className,
  side,
}: {
  className?: string;
  side: Side;
}) => (
  <>
    <span
      aria-hidden
      className={cn(
        "size-2.5 shrink-0 rounded-full",
        side === "own" ? "bg-battle-own" : "bg-battle-enemy",
        className
      )}
    />
    <span className="sr-only">{side === "own" ? "Your side:" : "Enemy:"}</span>
  </>
);
