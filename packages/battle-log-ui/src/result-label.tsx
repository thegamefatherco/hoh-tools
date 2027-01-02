import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { cn } from "@hoh-tools/ui/lib/utils";

const LABELS = { active: "Unfinished", lost: "Lost", won: "Won" } as const;

/** "Won", "Lost", or that nobody knows. */
export const ResultLabel = ({
  className,
  result,
}: {
  className?: string;
  result: BattleSummary["result"];
}) => (
  <span
    className={cn(
      "inline-flex shrink-0 justify-center px-1.5 font-medium",
      result === "won" && "bg-fb-green-soft text-fb-green",
      result === "lost" && "bg-fb-red-soft text-fb-red",
      (result === null || result === "active") && "bg-muted",
      className
    )}
  >
    {result === null ? "Unknown" : LABELS[result]}
  </span>
);
