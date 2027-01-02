import { createQueuedUpdater } from "../queued-update";
import { createAlertChecks } from "./alert-checks";
import { alertDefinition } from "./alert-definitions";
import { alertId, gameServerOf } from "./alert-id";
import { openGame } from "./open-game";
import { alertContent } from "./settings";
import { showAlerts } from "./show-alert";
import type { Alert } from "./show-alert";
import { alertQueueItem, alertSettingsItem } from "./storage";
import { sortOut, takeWaiting, withSnoozed } from "./waiting-alerts";

/** The way every alert takes to the player: past the pause, the quiet hours and the snooze. */

const MS_PER_MINUTE = 60_000;
/** Everything that waits shares one check. */
const QUEUE_KEY = "waiting";

const updateQueue = createQueuedUpdater(
  alertQueueItem,
  "the waiting alerts",
  "hoh-tools:alert-queue"
);

const showWaiting = async (): Promise<number | null> => {
  const settings = await alertSettingsItem.getValue();
  let shown: readonly Alert[] = [];
  let nextAt: number | null = null;
  const isSaved = await updateQueue((queue) => {
    const taken = takeWaiting(queue, settings, Date.now());
    ({ nextAt, shown } = taken);
    return taken.queue;
  });
  if (!isSaved) {
    throw new Error("The waiting alerts were not saved");
  }
  await showAlerts(shown, settings);
  return nextAt;
};

const checks = createAlertChecks(
  "delivery",
  "the waiting alerts",
  showWaiting,
  () => Promise.resolve([QUEUE_KEY])
);

/** Shows alerts now, or keeps them for when the quiet hours end. */
export const deliverAlerts = async (
  alerts: readonly Alert[]
): Promise<void> => {
  if (alerts.length === 0) {
    return;
  }
  const settings = await alertSettingsItem.getValue();
  let shown: readonly Alert[] = [];
  await updateQueue((queue) => {
    const sorted = sortOut(queue, alerts, settings, Date.now());
    ({ shown } = sorted);
    return sorted.queue;
  });
  await showAlerts(shown, settings);
  await checks.check(QUEUE_KEY);
};

/** Shows one alert with made-up values, whether it is on or not. */
export const testAlert = async (definitionId: string): Promise<void> => {
  const settings = await alertSettingsItem.getValue();
  const alert: Alert = {
    ...alertContent(
      settings,
      definitionId,
      alertDefinition(definitionId).sample
    ),
    id: alertId("test", definitionId),
  };
  await updateQueue(
    (queue) =>
      sortOut(
        queue,
        [alert],
        {
          ...settings,
          isPaused: false,
          quietHours: { ...settings.quietHours, isOn: false },
        },
        Date.now()
      ).queue
  );
  await showAlerts([alert], settings);
};

const snooze = async (id: string): Promise<void> => {
  const { snoozeMinutes } = await alertSettingsItem.getValue();
  await browser.notifications.clear(id);
  await updateQueue((queue) =>
    withSnoozed(queue, id, Date.now() + snoozeMinutes * MS_PER_MINUTE)
  );
  await checks.check(QUEUE_KEY);
};

/** Listens for clicks and alarms. Call it while the background starts, before any `await`. */
export const setupDelivery = (): void => {
  checks.listen();
  browser.notifications.onClicked.addListener((id) => {
    void browser.notifications.clear(id);
    const server = gameServerOf(id);
    if (server !== null && server !== "") {
      void openGame(server);
    }
  });
  // Firefox shows no buttons. The only one is "Snooze".
  browser.notifications.onButtonClicked?.addListener((id) => {
    void snooze(id);
  });
  // Quiet hours that are turned off or moved let go of what they held.
  alertSettingsItem.watch(() => {
    void checks.checkAll();
  });
  void checks.checkAll();
};
