import { StorageKey } from "@hoh-tools/proxy/enums";

import type { QueueState } from "./queue-timers";
import type { EventReminder, SentReminders } from "./reminder-schedule";
import type { WatchedResources } from "./resource-checks";
import type { ResourceState } from "./resource-state";
import { DEFAULT_ALERT_SETTINGS } from "./settings";
import type { AlertSettings } from "./settings";
import { migrateSettings } from "./settings-migration";
import type { AlertSound } from "./sound-file";
import { EMPTY_ALERT_QUEUE } from "./waiting-alerts";
import type { AlertQueue } from "./waiting-alerts";

export const alertSettingsItem = storage.defineItem<AlertSettings>(
  `local:${StorageKey.ALERT_SETTINGS}`,
  {
    fallback: DEFAULT_ALERT_SETTINGS,
    migrations: { 2: migrateSettings },
    version: 2,
  }
);

/** Alerts that wait for the quiet hours or a snooze to end. */
export const alertQueueItem = storage.defineItem<AlertQueue>(
  `local:${StorageKey.ALERT_QUEUE}`,
  { fallback: EMPTY_ALERT_QUEUE }
);

export const alertSoundsItem = storage.defineItem<Record<string, AlertSound>>(
  `local:${StorageKey.ALERT_SOUNDS}`,
  { fallback: {} }
);

/** By server ("un0"). */
export const queueTimersItem = storage.defineItem<Record<string, QueueState>>(
  `local:${StorageKey.QUEUE_TIMERS}`,
  { fallback: {} }
);

/** The events the player wants to be reminded of. */
export const eventRemindersItem = storage.defineItem<readonly EventReminder[]>(
  `local:${StorageKey.EVENT_REMINDERS}`,
  { fallback: [] }
);

/** Apart from the reminders, so that only the background writes it. */
export const sentRemindersItem = storage.defineItem<SentReminders>(
  `local:${StorageKey.EVENT_REMINDERS_SENT}`,
  { fallback: {} }
);

/** What the player has of each resource with a limit, by server. */
export const resourceStatesItem = storage.defineItem<
  Record<string, ResourceState>
>(`local:${StorageKey.RESOURCE_STATES}`, { fallback: {} });

/** Apart from the amounts, so that only the alert checks write it. By server. */
export const watchedResourcesItem = storage.defineItem<
  Record<string, WatchedResources>
>(`local:${StorageKey.RESOURCE_WATCH}`, { fallback: {} });
