import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hoh-tools/ui/components/table";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { PointerEvent } from "react";

import { formatClock } from "./format.ts";

/** Both sides of a battle over time. */

export interface ChartPoint {
  at: number;
  enemy: number;
  own: number;
}

const WIDTH = 600;
const HEIGHT = 150;
const LEFT = 44;
const BOTTOM = 18;
const TOP = 8;
const RIGHT = 8;
/** Lines at these shares of the axis, with the side their time is written on. */
const GRID_LINES = [
  { anchor: "start", share: 0 },
  { anchor: "middle", share: 0.5 },
  { anchor: "end", share: 1 },
] as const;
/** Rows of the table: every point would be too many to read. */
const TABLE_ROWS = 12;
const TOOLTIP_FLIP = 0.6;
const PERCENT = 100;

const SERIES = [
  { color: "var(--battle-own)", key: "own", label: "Your side" },
  { color: "var(--battle-enemy)", key: "enemy", label: "Enemy" },
] as const;

/** The next round number above, so that the axis has clean steps. */
const niceMax = (value: number): number => {
  if (value <= 0) {
    return 1;
  }
  const size = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 10].find((factor) => factor * size >= value) ?? 10;
  return step * size;
};

const ValuesTable = ({
  format,
  points,
}: {
  format: (value: number) => string;
  points: readonly ChartPoint[];
}) => {
  const step = Math.max(1, Math.ceil(points.length / TABLE_ROWS));
  const rows = points.filter(
    (_point, index) => index % step === 0 || index === points.length - 1
  );
  return (
    <Collapsible>
      <CollapsibleTrigger className="group text-muted-foreground hover:text-foreground flex items-center gap-1 outline-none focus-visible:underline">
        Show values
        <ChevronDown
          aria-hidden
          className="size-4 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              {SERIES.map(({ key, label }) => (
                <TableHead className="text-right" key={key}>
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((point) => (
              <TableRow key={point.at}>
                <TableCell className="tabular-nums">
                  {formatClock(point.at)}
                </TableCell>
                {SERIES.map(({ key }) => (
                  <TableCell className="text-right tabular-nums" key={key}>
                    {format(point[key])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CollapsibleContent>
    </Collapsible>
  );
};

export const LineChart = ({
  format,
  max,
  points,
  title,
}: {
  format: (value: number) => string;
  /** The top of the axis; found from the values without it. */
  max?: number;
  points: readonly ChartPoint[];
  title: string;
}) => {
  const titleId = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const end = points.at(-1)?.at ?? 1;
  const top =
    max ??
    niceMax(Math.max(...points.flatMap(({ enemy, own }) => [enemy, own])));
  const x = (at: number): number => LEFT + (at / end) * (WIDTH - LEFT - RIGHT);
  const y = (value: number): number =>
    HEIGHT - BOTTOM - (value / top) * (HEIGHT - BOTTOM - TOP);
  const point = hovered === null ? undefined : points[hovered];

  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const inside = ((event.clientX - box.left) / box.width) * WIDTH;
    const at = ((inside - LEFT) / (WIDTH - LEFT - RIGHT)) * end;
    let nearest = 0;
    for (const [index, candidate] of points.entries()) {
      const best = points[nearest]?.at ?? 0;
      if (Math.abs(candidate.at - at) < Math.abs(best - at)) {
        nearest = index;
      }
    }
    setHovered(nearest);
  };

  return (
    <figure aria-labelledby={titleId} className="grid gap-1.5">
      <figcaption className="flex flex-wrap items-center gap-x-4" id={titleId}>
        <span className="font-medium">{title}</span>
        {SERIES.map(({ color, key, label }) => (
          <span
            className="text-muted-foreground flex items-center gap-1.5"
            key={key}
          >
            <span
              aria-hidden
              className="h-0.5 w-3"
              style={{ background: color }}
            />
            {label}
          </span>
        ))}
      </figcaption>
      <div className="relative">
        <svg
          aria-hidden
          className="block w-full touch-pan-y"
          onPointerLeave={() => {
            setHovered(null);
          }}
          onPointerMove={onPointerMove}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        >
          {GRID_LINES.map(({ anchor, share }) => (
            <g key={share}>
              <line
                className="stroke-border"
                x1={LEFT}
                x2={WIDTH - RIGHT}
                y1={y(top * share)}
                y2={y(top * share)}
              />
              <text
                className="fill-muted-foreground text-[10px] tabular-nums"
                dominantBaseline="middle"
                textAnchor="end"
                x={LEFT - 6}
                y={y(top * share)}
              >
                {format(top * share)}
              </text>
              <text
                className="fill-muted-foreground text-[10px] tabular-nums"
                textAnchor={anchor}
                x={x(end * share)}
                y={HEIGHT - 4}
              >
                {formatClock(end * share)}
              </text>
            </g>
          ))}
          {SERIES.map(({ color, key }) => (
            <polyline
              fill="none"
              key={key}
              points={points
                .map((entry) => `${x(entry.at)},${y(entry[key])}`)
                .join(" ")}
              stroke={color}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
            />
          ))}
          {point !== undefined && (
            <>
              <line
                className="stroke-muted-foreground"
                x1={x(point.at)}
                x2={x(point.at)}
                y1={TOP}
                y2={HEIGHT - BOTTOM}
              />
              {SERIES.map(({ color, key }) => (
                <circle
                  className="stroke-background"
                  cx={x(point.at)}
                  cy={y(point[key])}
                  fill={color}
                  key={key}
                  r={4}
                  strokeWidth={2}
                />
              ))}
            </>
          )}
        </svg>
        {point !== undefined && (
          <div
            className="bg-popover text-popover-foreground border-border pointer-events-none absolute top-0 grid gap-0.5 border px-2 py-1"
            style={
              point.at / end > TOOLTIP_FLIP
                ? { right: `${PERCENT - (x(point.at) / WIDTH) * PERCENT + 2}%` }
                : { left: `${(x(point.at) / WIDTH) * PERCENT + 2}%` }
            }
          >
            <span className="text-muted-foreground tabular-nums">
              {formatClock(point.at)}
            </span>
            {SERIES.map(({ color, key, label }) => (
              <span className="flex items-center gap-1.5" key={key}>
                <span
                  aria-hidden
                  className="h-0.5 w-3"
                  style={{ background: color }}
                />
                <span className="font-medium tabular-nums">
                  {format(point[key])}
                </span>
                <span className="text-muted-foreground">{label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <ValuesTable format={format} points={points} />
    </figure>
  );
};
