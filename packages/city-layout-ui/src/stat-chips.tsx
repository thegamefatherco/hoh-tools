import { categoryName } from "@hoh-tools/city-layout/data";
import { formatNumber, formatShare } from "@hoh-tools/city-layout/format";
import type { CategoryReport } from "@hoh-tools/city-layout/scoring";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hoh-tools/ui/components/tooltip";

import { categoryColor } from "./colors";

const PERCENT = 100;
const HOURS_PER_DAY = 24;

const detailOf = (report: CategoryReport): string => {
  const tiers = `tiers 0/1/2/3: ${report.tiers.join("/")}`;
  if (report.percent) {
    return `${report.count} buildings · ${tiers}`;
  }
  const total = report.base + report.bonus;
  return `Base ${formatNumber(report.base)}/h → ${formatNumber(total)}/h (${formatNumber(HOURS_PER_DAY * total)}/day) · ${tiers}`;
};

const StatChip = ({ report }: { report: CategoryReport }) => {
  const share = report.max ? report.bonus / report.max : 0;
  const color = categoryColor(report.category);
  const value = report.percent
    ? `${formatNumber(report.bonus * PERCENT)} / ${formatNumber(report.max * PERCENT)}`
    : `+${formatNumber(report.bonus)}/h`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            className="border-border bg-card focus-visible:ring-ring/50 grid min-w-36 gap-1 border px-2.5 py-1.5 outline-none focus-visible:ring-2"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable so keyboard users get the tooltip
            tabIndex={0}
          />
        }
      >
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full"
            style={{ background: color }}
          />
          {categoryName(report.category)} · {formatShare(share)} of max
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums">
          {value}
        </span>
        <span className="bg-muted block h-1 w-full overflow-hidden">
          <span
            className="block h-full"
            style={{
              background: color,
              width: `${(share * PERCENT).toFixed(1)}%`,
            }}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>{detailOf(report)}</TooltipContent>
    </Tooltip>
  );
};

/** One chip per weighted category, or a placeholder. */
export const StatChips = ({
  placeholder,
  reports,
}: {
  placeholder: string | null;
  reports: readonly CategoryReport[];
}) => {
  if (placeholder !== null) {
    return (
      <div className="border-border text-muted-foreground border border-dashed px-2.5 py-2 text-xs">
        {placeholder}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {reports.map((report) => (
        <StatChip key={report.category} report={report} />
      ))}
    </div>
  );
};
