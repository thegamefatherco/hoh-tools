import { formatTicking } from "@hoh-tools/events-ui/duration";
import { useNow } from "@hoh-tools/events-ui/use-now";
import type { LimitedResource } from "@hoh-tools/gamedata/resources";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hoh-tools/ui/components/card";
import { Separator } from "@hoh-tools/ui/components/separator";
import { Fragment, useId } from "react";

import { RESOURCE_GROUP_LABELS } from "@/lib/alerts/resource-groups";
import { amountAt, fullAt, limitOf } from "@/lib/alerts/resource-state";
import type { ResourceState } from "@/lib/alerts/resource-state";

import { formatMoment, TrackerGroup, TrackerRow } from "./tracker-row";

const SECOND_MS = 1000;
const PERCENT = 100;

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
    <TrackerRow
      detail={`${amount.toLocaleString("en")} / ${limit.toLocaleString("en")}`}
      isDone={isFull}
      label={resource.name}
      percent={Math.min(PERCENT, (amount / limit) * PERCENT)}
      progressLabel={`Amount: ${resource.name}`}
      status={isFull ? "Full" : left}
      statusTitle={at === null ? undefined : `Full ${formatMoment(at)}`}
    />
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
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="text-base font-semibold" id={headingId}>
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
                <h3>{server}</h3>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {[...Map.groupBy(resources, ({ group }) => group)].map(
                ([group, alike], index) => (
                  <Fragment key={group}>
                    {index > 0 && <Separator />}
                    <TrackerGroup label={RESOURCE_GROUP_LABELS[group]}>
                      {alike.map((resource) => (
                        <Row
                          key={resource.id}
                          now={now}
                          resource={resource}
                          state={state}
                        />
                      ))}
                    </TrackerGroup>
                  </Fragment>
                )
              )}
            </CardContent>
          </Card>
        ))
      )}
    </section>
  );
};
