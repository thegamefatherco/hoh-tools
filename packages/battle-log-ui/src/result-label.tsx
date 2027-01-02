import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { cn } from "@hoh-tools/ui/lib/utils";

export const RESULT_LABELS = {
  won: "Won",
  lost: "Lost",
  active: "Unfinished",
  unknown: "Unknown",
} as const;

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
    {RESULT_LABELS[result ?? "unknown"]}
  </span>
);
