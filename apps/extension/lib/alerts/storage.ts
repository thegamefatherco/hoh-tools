import { StorageKey } from "@hoh-tools/proxy/enums";

import type { QueueState } from "./queue-timers";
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
