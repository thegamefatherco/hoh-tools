import { formatTicking } from "@hoh-tools/events-ui/duration";
import { useNow } from "@hoh-tools/events-ui/use-now";
import type { LimitedResource } from "@hoh-tools/gamedata/resources";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hoh-tools/ui/components/card";
import { Progress } from "@hoh-tools/ui/components/progress";
import { useId } from "react";

import { RESOURCE_GROUP_LABELS } from "@/lib/alerts/resource-groups";
import { amountAt, fullAt, limitOf } from "@/lib/alerts/resource-state";
import type { ResourceState } from "@/lib/alerts/resource-state";

const SECOND_MS = 1000;
const PERCENT = 100;
/** The bars creep forward every second: animating each step costs a lot and can't be seen. */
const STILL_BAR = "**:data-[slot=progress-indicator]:transition-none";

const end = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  weekday: "short",
});

const Row = ({
  now,
  resource,
  state,
}: {
  now: number;
  resource: LimitedResource;
  state: ResourceState;
}) => {
  const amount = amountAt(state, resource, now);
  const limit = limitOf(state, resource);
  const isFull = amount >= limit;
  const at = isFull ? null : fullAt(state, resource);
  const isGuess = state.resources[resource.id]?.isGuess === true;
  const left =
    at === null
      ? null
      : `Full in ${isGuess ? "about " : ""}${formatTicking(at - now)}`;
  return (
    <li className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate" title={resource.name}>
          {resource.name}{" "}
          <span className="text-muted-foreground tabular-nums">
            {amount.toLocaleString("en")} / {limit.toLocaleString("en")}
          </span>
        </span>
        <span
          className={
            isFull
              ? "shrink-0 font-medium"
              : "text-muted-foreground shrink-0 tabular-nums"
          }
          title={at === null ? undefined : `Full ${end.format(at)}`}
        >
          {isFull ? "Full" : left}
        </span>
      </span>
      <Progress
        aria-label={`Amount: ${resource.name}`}
        className={STILL_BAR}
        value={Math.min(PERCENT, (amount / limit) * PERCENT)}
      />
    </li>
  );
};

export interface ServerResources {
  resources: readonly LimitedResource[];
  server: string;
  state: ResourceState;
}

/** How much the player has of what has a limit, and when each is full. */
export const ResourceTrackers = ({
  servers,
}: {
  servers: readonly ServerResources[];
}) => {
  const headingId = useId();
  const now = useNow(SECOND_MS);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 className="text-xl font-medium" id={headingId}>
        Current resources
      </h2>
      {servers.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          Nothing read yet. Open or reload the game to read your resources.
        </p>
      ) : (
        servers.map(({ resources, server, state }) => (
          <Card key={server} size="sm">
            <CardHeader>
              <CardTitle>
                <h3 className="text-lg font-bold">{server}</h3>
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-accent grid gap-3">
              {[...Map.groupBy(resources, ({ group }) => group)].map(
                ([group, alike]) => (
                  <section
                    aria-label={RESOURCE_GROUP_LABELS[group]}
                    className="grid gap-2 border p-4"
                    key={group}
                  >
                    <h4 className="font-bold underline">
                      {RESOURCE_GROUP_LABELS[group]}
                    </h4>
                    <ul className="grid gap-4">
                      {alike.map((resource) => (
                        <Row
                          key={resource.id}
                          now={now}
                          resource={resource}
                          state={state}
                        />
                      ))}
                    </ul>
                  </section>
                )
              )}
            </CardContent>
          </Card>
        ))
      )}
    </section>
  );
};
