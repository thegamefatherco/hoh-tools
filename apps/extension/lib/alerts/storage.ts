import { StorageKey } from "@hoh-tools/proxy/enums";

import type { QueueState } from "./queue-timers";
import type { EventReminder, SentReminders } from "./reminder-schedule";
import { DEFAULT_ALERT_SETTINGS } from "./settings";
import type { AlertSettings } from "./settings";
import type { AlertSound } from "./sound-file";

export const alertSettingsItem = storage.defineItem<AlertSettings>(
  `local:${StorageKey.ALERT_SETTINGS}`,
  { fallback: DEFAULT_ALERT_SETTINGS }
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
