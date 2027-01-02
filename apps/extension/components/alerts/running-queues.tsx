import { formatTicking } from "@hoh-tools/events-ui/duration";
import { useNow } from "@hoh-tools/events-ui/use-now";
import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hoh-tools/ui/components/card";
import { Separator } from "@hoh-tools/ui/components/separator";
import { Fragment, useId, useMemo } from "react";

import { cityProgress, percentOf } from "@/lib/alerts/queue-progress";
import type { CityProgress, ProgressRow } from "@/lib/alerts/queue-progress";
import type { QueueState } from "@/lib/alerts/queue-timers";

import { formatMoment, TrackerGroup, TrackerRow } from "./tracker-row";

const SECOND_MS = 1000;
const SECTION_LABELS: Readonly<Record<TimerKind, string>> = {
  building: "Constructions and upgrades",
  expansion: "Expansions",
  production: "Productions",
};
const WORK_LABELS = { construction: "Construction", upgrade: "Upgrade" };

const Row = ({ now, row }: { now: number; row: ProgressRow }) => {
  const { count, endsAt, name, work } = row;
  const label = count === 1 ? name : `${count}× ${name}`;
  const isReady = endsAt <= now;
  return (
    <TrackerRow
      detail={work === undefined ? undefined : `· ${WORK_LABELS[work]}`}
      isDone={isReady}
      label={label}
      percent={percentOf(row, now)}
      progressLabel={`Progress: ${label}`}
      status={isReady ? "Ready" : formatTicking(endsAt - now)}
      statusTitle={`Ends ${formatMoment(endsAt)}`}
    />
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
    <CardContent className="flex flex-col gap-3">
      {city.sections.map(({ kind, rows }, index) => (
        <Fragment key={kind}>
          {index > 0 && <Separator />}
          <TrackerGroup label={SECTION_LABELS[kind]}>
            {rows.map((row) => (
              <Row key={row.key} now={now} row={row} />
            ))}
          </TrackerGroup>
        </Fragment>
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
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="text-base font-semibold" id={headingId}>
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
