import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hoh-tools/ui/components/tooltip";
import { CircleHelp } from "lucide-react";

const SYNTAX = [
  ["type:farm", "type, family or alias (house, culture, siege, premium…)"],
  ["type:farm,home", "comma = any of"],
  ["level:>=12 level:<30", "levels (=, <, <=, >, >=; the colon is optional)"],
  ["era:byz · age:>=feudal", "age by name, or compared in game order"],
  ["size:3x3", "footprint, either way round"],
  ["is:water · is:culture · is:pinned", "flags (pinned: added list only)"],
  ["-type:home", "a leading - excludes"],
] as const;

/** Match count, parse errors and a tooltip with the filter syntax. */
export const QueryHint = ({
  errors,
  summary,
}: {
  errors: readonly string[];
  summary: string;
}) => (
  <div className="text-muted-foreground flex items-start gap-1.5 text-xs">
    <p className="min-w-0 flex-1">
      {summary}
      {errors.length > 0 ? (
        <span className="text-destructive"> · {errors.join(" · ")}</span>
      ) : null}
    </p>
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label="Filter syntax"
            className="hover:text-foreground focus-visible:ring-ring/50 shrink-0 outline-none focus-visible:ring-2"
            type="button"
          />
        }
      >
        <CircleHelp className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
          {SYNTAX.map(([example, meaning]) => (
            <div className="contents" key={example}>
              <dt className="font-mono">{example}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </TooltipContent>
    </Tooltip>
  </div>
);
