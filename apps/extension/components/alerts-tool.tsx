import { useNow } from "@hoh-tools/events-ui/use-now";
import { LIMITED_RESOURCES } from "@hoh-tools/gamedata/resources";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Label } from "@hoh-tools/ui/components/label";
import { useId } from "react";

import { useGameEvents } from "@/hooks/use-game-events";
import { useStorageItem } from "@/hooks/use-storage-item";
import { definitionsOf, resourceAlertId } from "@/lib/alerts/alert-definitions";
import { isInSeason } from "@/lib/alerts/resource-checks";
import type { ResourceState } from "@/lib/alerts/resource-state";
import { resolveRule } from "@/lib/alerts/settings";
import type { AlertSettings } from "@/lib/alerts/settings";
import {
  alertSettingsItem,
  alertSoundsItem,
  eventRemindersItem,
  queueTimersItem,
  resourceStatesItem,
} from "@/lib/alerts/storage";
import type { StoredEvents } from "@/lib/save-events";

import { AlertGroup } from "./alerts/alert-group";
import { updateSettings } from "./alerts/change-settings";
import { CityFilter } from "./alerts/city-filter";
import { DeliverySettings } from "./alerts/delivery-settings";
import { ReminderList } from "./alerts/reminder-list";
import { ResourceTrackers } from "./alerts/resource-trackers";
import type { ServerResources } from "./alerts/resource-trackers";
import { RunningQueues } from "./alerts/running-queues";
import { SoundList } from "./alerts/sound-list";
import { toggled } from "./alerts/toggled";

/** What each world's tracker lists: what fills up, and what else the player has an alert for. */
const trackedResources = (
  states: Readonly<Record<string, ResourceState>>,
  settings: AlertSettings,
  events: StoredEvents,
  now: number
): ServerResources[] =>
  Object.entries(states).flatMap(([server, state]) => {
    const resources = LIMITED_RESOURCES.filter(
      ({ id, kind }) =>
        state.resources[id] !== undefined &&
        isInSeason(id, events[server]?.events, now) &&
        (kind !== "cap" || resolveRule(settings, resourceAlertId(id)).isOn)
    );
    return resources.length === 0 ? [] : [{ resources, server, state }];
  });

const CITY_ALERTS = definitionsOf("cities");
const EVENT_ALERTS = definitionsOf("events");
const RESOURCE_ALERTS = definitionsOf("resources");
/** Listed before the others: what every player runs out of. */
const MAIN_KINDS: ReadonlySet<string> = new Set(["refill", "storage"]);
const MAIN_RESOURCES = new Set(
  LIMITED_RESOURCES.filter(({ kind }) => MAIN_KINDS.has(kind)).map(({ id }) =>
    resourceAlertId(id)
  )
);

/** Notifications for what the player waits for, the same on every world. */
export const AlertsTool = () => {
  const pauseId = useId();
  const settings = useStorageItem(alertSettingsItem);
  const sounds = useStorageItem(alertSoundsItem);
  const servers = useStorageItem(queueTimersItem);
  const reminders = useStorageItem(eventRemindersItem);
  const states = useStorageItem(resourceStatesItem);
  const gameEvents = useGameEvents();
  const now = useNow();
  // Nothing to show yet: the defaults would flash before the player's choices.
  if (
    settings === undefined ||
    sounds === undefined ||
    servers === undefined ||
    reminders === undefined ||
    states === undefined
  ) {
    return null;
  }
  const isListed = (id: string): boolean =>
    MAIN_RESOURCES.has(id) || settings.rules[id]?.isOn === true;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4">
      <header className="grid gap-1">
        <h1 className="text-lg font-semibold">Alerts</h1>
        <p className="text-muted-foreground text-xs">
          Get a notification when a resource is full, something finishes in your
          cities or an event comes up, on any world. The game can be closed; the
          browser has to be running.
        </p>
        <div className="flex items-center gap-2 pt-2">
          <Checkbox
            checked={settings.isPaused}
            id={pauseId}
            onCheckedChange={(isPaused) => {
              void updateSettings((current) => ({ ...current, isPaused }));
            }}
          />
          <Label htmlFor={pauseId}>Pause all alerts</Label>
        </div>
      </header>
      <ResourceTrackers
        servers={trackedResources(states, settings, gameEvents, now)}
      />
      <AlertGroup
        definitions={RESOURCE_ALERTS.filter(({ id }) => isListed(id))}
        id="resources"
        label="Resource alerts"
        more={RESOURCE_ALERTS.filter(({ id }) => !isListed(id))}
        settings={settings}
        sounds={sounds}
      />
      <AlertGroup
        definitions={CITY_ALERTS}
        id="cities"
        label="City alerts"
        settings={settings}
        sounds={sounds}
      >
        <CityFilter
          muted={settings.mutedCultures ?? []}
          onChange={(culture, isMuted) => {
            void updateSettings((current) => ({
              ...current,
              mutedCultures: toggled(current.mutedCultures, culture, isMuted),
            }));
          }}
        />
      </AlertGroup>
      <AlertGroup
        definitions={EVENT_ALERTS}
        id="events"
        label="Event alerts"
        settings={settings}
        sounds={sounds}
      >
        <ReminderList reminders={reminders} />
      </AlertGroup>
      <DeliverySettings settings={settings} />
      <SoundList sounds={sounds} />
      <RunningQueues servers={servers} />
    </div>
  );
};
