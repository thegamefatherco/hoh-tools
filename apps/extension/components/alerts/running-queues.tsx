import { formatTicking } from "@hoh-tools/events-ui/duration";
import { useNow } from "@hoh-tools/events-ui/use-now";
import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hoh-tools/ui/components/card";
import { Progress } from "@hoh-tools/ui/components/progress";
import { useId, useMemo } from "react";

import { cityProgress, percentOf } from "@/lib/alerts/queue-progress";
import type { CityProgress, ProgressRow } from "@/lib/alerts/queue-progress";
import type { QueueState } from "@/lib/alerts/queue-timers";

const SECOND_MS = 1000;
const SECTION_LABELS: Readonly<Record<TimerKind, string>> = {
  building: "Constructions and upgrades",
  expansion: "Expansions",
  production: "Productions",
};
const WORK_LABELS = { construction: "Construction", upgrade: "Upgrade" };

const end = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  weekday: "short",
});

/** The bars creep forward every second: animating each step costs a lot and can't be seen. */
const STILL_BAR = "**:data-[slot=progress-indicator]:transition-none";

const Row = ({ now, row }: { now: number; row: ProgressRow }) => {
  const { count, endsAt, name, work } = row;
  const percent = percentOf(row, now);
  const label = count === 1 ? name : `${count}× ${name}`;
  return (
    // Rows out of view aren't drawn: all of them change every second. The size is a row's own, so
    // that the scrollbar doesn't jump.
    <li className="flex flex-col gap-1 [contain-intrinsic-size:auto_1.72rem] [content-visibility:auto]">
      <span className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate" title={label}>
          {label}
          {work !== undefined && (
            <span className="text-muted-foreground">
              {" "}
              · {WORK_LABELS[work]}
            </span>
          )}
        </span>
        <span
          className="text-muted-foreground shrink-0 tabular-nums"
          title={`Ends ${end.format(endsAt)}`}
        >
          {endsAt > now ? formatTicking(endsAt - now) : "Ready"}
        </span>
      </span>
      {percent !== null && (
        <Progress
          aria-label={`Progress: ${label}`}
          className={STILL_BAR}
          value={percent}
        />
      )}
    </li>
  );
};

const CityCard = ({ city, now }: { city: CityProgress; now: number }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle>
        <h3>
          {city.name}{" "}
          <span className="text-muted-foreground font-normal">
            {city.server}
          </span>
        </h3>
      </CardTitle>
    </CardHeader>
    <CardContent className="grid gap-3">
      {city.sections.map(({ kind, rows }) => (
        <section
          aria-label={SECTION_LABELS[kind]}
          className="grid gap-2"
          key={kind}
        >
          <h4 className="text-muted-foreground">{SECTION_LABELS[kind]}</h4>
          <ul className="grid gap-2">
            {rows.map((row) => (
              <Row key={row.key} now={now} row={row} />
            ))}
          </ul>
        </section>
      ))}
    </CardContent>
  </Card>
);

/** What runs in each city, so the player sees how far it is and that the game was read. */
export const RunningQueues = ({
  servers,
}: {
  servers: Readonly<Record<string, QueueState>>;
}) => {
  const headingId = useId();
  const now = useNow(SECOND_MS);
  const cities = useMemo(() => cityProgress(servers), [servers]);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 className="text-xs font-medium" id={headingId}>
        Running now
      </h2>
      {cities.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          Nothing is running. Open or reload the game to read your cities.
        </p>
      ) : (
        cities.map((city) => (
          <CityCard
            city={city}
            key={`${city.server}|${city.gameId}`}
            now={now}
          />
        ))
      )}
    </section>
  );
};
