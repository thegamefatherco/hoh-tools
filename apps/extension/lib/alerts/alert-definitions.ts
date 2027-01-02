import { LIMITED_RESOURCES } from "@hoh-tools/gamedata/resources";
import type { LimitedResource } from "@hoh-tools/gamedata/resources";

import type { TemplateValues } from "./alert-template";
import { RESOURCE_GROUP_LABELS } from "./resource-groups";

/**
 * Everything the player can be alerted about. The settings, the tool and the notifications all
 * read this list: a new alert is a new entry here, and a feature that says when it is due.
 */

export type AlertGroupId = "cities" | "events" | "resources";

/**
 * When an alert can come.
 * - `before`: at the end, or some minutes before it.
 * - `amount`: the same, or at an amount the player picks.
 * - `reached`: only once the limit is reached: nobody knows when that will be.
 * - `own`: set elsewhere, for each event.
 */
export type AlertTiming = "amount" | "before" | "own" | "reached";

export interface AlertDefinition {
  group: AlertGroupId;
  /** Kept in the player's settings: it must not change. */
  id: string;
  label: string;
  /** For `amount`: what can be picked goes up to this, unless the player's own limit is higher. */
  limit?: number;
  message: string;
  /** Made-up values, to show what a text looks like. Their names are the placeholders. */
  sample: TemplateValues;
  /** Alerts with the same one are listed together, under it. */
  section?: string;
  /** Lists the kinds of buildings it is about, to leave some out. */
  hasBuildingTypes?: boolean;
  timing: AlertTiming;
  title: string;
}

const CITY_SAMPLE = { city: "Capital", world: "un1" };
const CITY_MESSAGE = "{names}\n{city} · {world}";
const CITY_TITLE = "{count} {status}";

const CITY_ALERTS: readonly AlertDefinition[] = [
  {
    group: "cities",
    id: "building",
    label: "Constructions and upgrades",
    message: CITY_MESSAGE,
    sample: {
      ...CITY_SAMPLE,
      count: "2 buildings",
      names: "2× Small Home",
      status: "ready",
    },
    timing: "before",
    title: CITY_TITLE,
  },
  {
    group: "cities",
    id: "expansion",
    label: "Expansions",
    message: CITY_MESSAGE,
    // Expansions have no names.
    sample: {
      ...CITY_SAMPLE,
      count: "1 expansion",
      names: null,
      status: "ready",
    },
    timing: "before",
    title: CITY_TITLE,
  },
  {
    group: "cities",
    hasBuildingTypes: true,
    id: "production",
    label: "Productions",
    message: CITY_MESSAGE,
    sample: {
      ...CITY_SAMPLE,
      count: "5 productions",
      names: "3× Tailor (Cape), 2× Small Home",
      status: "ready",
    },
    timing: "before",
    title: CITY_TITLE,
  },
];

const EVENT_SAMPLE = { name: "Treasure Hunt", time: "3 h", world: "un1" };

/** Which events these are about is picked in the event calendar. */
const EVENT_ALERTS: readonly AlertDefinition[] = [
  {
    group: "events",
    id: "event-start",
    label: "An event starts",
    message: "Ends in {time} · {world}",
    sample: EVENT_SAMPLE,
    timing: "own",
    title: "{name} has started",
  },
  {
    group: "events",
    id: "event-end",
    label: "An event ends soon",
    message: "{world}",
    sample: EVENT_SAMPLE,
    timing: "own",
    title: "{name} ends in {time}",
  },
];

const RESOURCE_PREFIX = "resource:";

export const resourceAlertId = (resourceId: string): string =>
  `${RESOURCE_PREFIX}${resourceId}`;

const resourceAlert = ({
  group,
  id,
  kind,
  limit,
  name,
}: LimitedResource): AlertDefinition => ({
  group: "resources",
  id: resourceAlertId(id),
  label: name,
  limit,
  message: "{amount} of {limit} · {world}",
  sample: {
    amount: limit.toLocaleString("en"),
    limit: limit.toLocaleString("en"),
    name,
    status: "full",
    world: "un1",
  },
  section: RESOURCE_GROUP_LABELS[group],
  timing: kind === "refill" ? "amount" : "reached",
  title: "{name}: {status}",
});

export const ALERT_DEFINITIONS: readonly AlertDefinition[] = [
  ...LIMITED_RESOURCES.map(resourceAlert),
  ...CITY_ALERTS,
  ...EVENT_ALERTS,
];

const DEFINITION_INDEX = new Map(
  ALERT_DEFINITIONS.map((definition) => [definition.id, definition])
);

export const alertDefinition = (id: string): AlertDefinition => {
  const definition = DEFINITION_INDEX.get(id);
  if (definition === undefined) {
    throw new Error(`There is no alert "${id}"`);
  }
  return definition;
};

export const definitionsOf = (group: AlertGroupId): AlertDefinition[] =>
  ALERT_DEFINITIONS.filter((definition) => definition.group === group);
