import { Progress } from "@hoh-tools/ui/components/progress";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { ReactNode } from "react";

/** The bars creep forward every second: animating each step costs a lot and can't be seen. */
const STILL_BAR = "**:data-[slot=progress-indicator]:transition-none";

const moment = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  weekday: "short",
});

/** "Sat 14:05". */
export const formatMoment = (at: number): string => moment.format(at);

/** Something that fills up or finishes: its name, what is left, and how far it is. */
export const TrackerRow = ({
  detail,
  isDone,
  label,
  percent,
  progressLabel,
  status,
  statusTitle,
}: {
  /** After the name, toned down. */
  detail?: ReactNode;
  isDone: boolean;
  label: string;
  /** Null when nobody knows how far it is. */
  percent: number | null;
  progressLabel: string;
  status: string | null;
  statusTitle?: string;
}) => (
  // Rows out of view aren't drawn: all of them change every second. The size is a row's own, so
  // that the scrollbar doesn't jump.
  <li className="flex flex-col gap-1 [contain-intrinsic-size:auto_1.72rem] [content-visibility:auto]">
    <span className="flex items-baseline justify-between gap-2">
      <span className="min-w-0 truncate" title={label}>
        {label}
        {detail !== undefined && (
          <span className="text-muted-foreground tabular-nums"> {detail}</span>
        )}
      </span>
      <span
        className={cn(
          "shrink-0 tabular-nums",
          isDone ? "font-medium" : "text-muted-foreground"
        )}
        title={statusTitle}
      >
        {status}
      </span>
    </span>
    {percent !== null && (
      <Progress
        aria-label={progressLabel}
        className={STILL_BAR}
        value={percent}
      />
    )}
  </li>
);

/** Rows that belong together, under what they have in common. */
export const TrackerGroup = ({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) => (
  <section aria-label={label} className="flex flex-col gap-2">
    <h4 className="text-muted-foreground text-xs font-medium">{label}</h4>
    <ul className="flex flex-col gap-2">{children}</ul>
  </section>
);
