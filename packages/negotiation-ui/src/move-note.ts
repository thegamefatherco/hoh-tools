import { describePattern, formatPercent } from "@hoh-tools/negotiation/format";
import type { SolveOk } from "@hoh-tools/negotiation/solver";

/** What to know about the recommended move, or null when there is nothing special about it. */
export const moveNote = ({
  alternatives,
  method,
  timedOut,
}: SolveOk): string | null => {
  if (timedOut) {
    return "The search hit its time limit, so this move is the best found rather than a proven optimum.";
  }
  const [best, runnerUp] = alternatives ?? [];
  if (method !== "table" || best === undefined) {
    return null;
  }
  const next =
    runnerUp === undefined
      ? ""
      : ` Next best: ${describePattern(runnerUp.pat)} at ${formatPercent(runnerUp.p)}.`;
  return `Opening: ${describePattern(best.pat)} gives ${formatPercent(best.p)} with best play afterwards.${next} Which specific items you use does not matter, only how many repeat.`;
};
