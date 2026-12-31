import { cityLabel } from "@hoh-tools/city-layout/label";
import { useId } from "react";

import { countOf } from "@/lib/alerts/alert-text";
import type { QueueState } from "@/lib/alerts/queue-timers";
import { ALERT_KINDS } from "@/lib/alerts/settings";

const time = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  weekday: "short",
});

interface RunningCity {
  gameId: string;
  /** One line per kind of queue: "12 productions, next at Mon 14:05". */
  lines: string[];
  name: string;
  server: string;
}

const runningCities = (
  servers: Readonly<Record<string, QueueState>>
): RunningCity[] =>
  Object.entries(servers).flatMap(([server, { cities, timers }]) =>
    [...new Set(timers.map(({ gameId }) => gameId))].map((gameId) => {
      const cityId = cities[gameId];
      const lines = ALERT_KINDS.flatMap((kind) => {
        const ends = timers
          .filter((timer) => timer.gameId === gameId && timer.kind === kind)
          .map(({ endsAt }) => endsAt);
        return ends.length === 0
          ? []
          : [
              `${countOf(kind, ends.length)}, next at ${time.format(Math.min(...ends))}`,
            ];
      });
      return {
        gameId,
        lines,
        name: cityId === undefined ? "Your city" : cityLabel(cityId),
        server,
      };
    })
  );

/** What the alerts wait for, by city, so the player can see that the game was read. */
export const RunningQueues = ({
  servers,
}: {
  servers: Readonly<Record<string, QueueState>>;
}) => {
  const headingId = useId();
  const cities = runningCities(servers);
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
        <ul className="flex flex-col gap-2">
          {cities.map(({ gameId, lines, name, server }) => (
            <li
              className="flex flex-col gap-1 border p-2 text-xs"
              key={`${server}|${gameId}`}
            >
              <span className="font-medium">
                {name}{" "}
                <span className="text-muted-foreground font-normal">
                  {server}
                </span>
              </span>
              {lines.map((line) => (
                <span className="tabular-nums" key={line}>
                  {line}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
