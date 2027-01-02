import type {
  AlertDefinition,
  AlertGroupId,
} from "@/lib/alerts/alert-definitions";
import type { AlertRule, AlertSettings } from "@/lib/alerts/settings";
import { alertSettingsItem } from "@/lib/alerts/storage";
import { createQueuedUpdater } from "@/lib/queued-update";
import type { Updater } from "@/lib/queued-update";

import { reportSave } from "../report-save";

/** Changes the player's alert settings. All of them go through one queue. */

const queueUpdate = createQueuedUpdater<AlertSettings>(
  alertSettingsItem,
  "the alert settings",
  "hoh-tools:alert-settings"
);

/** Resolves to whether it was saved; the player is told when it wasn't. */
export const updateSettings = async (
  update: Updater<AlertSettings>
): Promise<boolean> =>
  await reportSave(queueUpdate(update), "Could not save your alert settings.");

/** An undefined part goes back to what the group or the alert has by default. */
export const changeRule = async (
  id: string,
  change: Partial<AlertRule>
): Promise<boolean> =>
  await updateSettings((current) => ({
    ...current,
    rules: { ...current.rules, [id]: { ...current.rules[id], ...change } },
  }));

export const changeGroup = async (
  id: AlertGroupId,
  change: Pick<AlertRule, "soundId" | "when">
): Promise<boolean> =>
  await updateSettings((current) => ({
    ...current,
    groups: { ...current.groups, [id]: { ...current.groups[id], ...change } },
  }));

/** Turns several alerts on or off and keeps their other choices. */
export const turnAll = async (
  definitions: readonly AlertDefinition[],
  isOn: boolean
): Promise<boolean> =>
  await updateSettings((current) => ({
    ...current,
    rules: {
      ...current.rules,
      ...Object.fromEntries(
        definitions.map(({ id }) => [id, { ...current.rules[id], isOn }])
      ),
    },
  }));
