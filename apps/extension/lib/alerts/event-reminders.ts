import { createQueuedUpdater } from "../queued-update";
import { asStoredEvents, GAME_EVENTS_KEY } from "../save-events";
import { createAlertChecks } from "./alert-checks";
import { alertId } from "./alert-id";
import { deliverAlerts } from "./deliver";
import { checkReminders, reminderAlert } from "./reminder-schedule";
import type { DueReminder } from "./reminder-schedule";
import { removePastReminders } from "./reminder-store";
import { alertContent } from "./settings";
import {
  alertSettingsItem,
  eventRemindersItem,
  sentRemindersItem,
} from "./storage";

/** Reminds the player of events they asked for. Runs in the background. */

const FEATURE = "event";
/** One check for all servers; its alarm only has to be the feature's. */
const KEY = "next";

const updateSent = createQueuedUpdater(
  sentRemindersItem,
  "the sent event reminders"
);

const remind = async (due: readonly DueReminder[]): Promise<void> => {
  if (due.length === 0) {
    return;
  }
  const settings = await alertSettingsItem.getValue();
  const now = Date.now();
  await deliverAlerts(
    due.map((reminder) => {
      const { definitionId, values } = reminderAlert(reminder, now);
      return {
        ...alertContent(settings, definitionId, values),
        id: alertId(
          FEATURE,
          reminder.server,
          reminder.event.id,
          reminder.point
        ),
      };
    })
  );
};

const checkEvents = async (): Promise<number | null> => {
  const [reminders, stored] = await Promise.all([
    eventRemindersItem.getValue(),
    storage.getItem(GAME_EVENTS_KEY),
  ]);
  const servers = asStoredEvents(stored);
  let due: DueReminder[] = [];
  let nextAt: number | null = null;
  // Saved before they are shown, so checks that run at once don't remind twice.
  const isSaved = await updateSent((sent) => {
    const result = checkReminders(reminders, servers, sent, Date.now());
    ({ due, nextAt } = result);
    const isSame = JSON.stringify(sent) === JSON.stringify(result.sent);
    return isSame ? sent : result.sent;
  });
  if (!isSaved) {
    throw new Error("The sent reminders were not saved");
  }
  await remind(due);
  await removePastReminders(servers);
  return nextAt;
};

const checks = createAlertChecks(
  FEATURE,
  "the event reminders",
  checkEvents,
  () => Promise.resolve([KEY])
);

/** Listens for alarms. Call it while the background starts, before any `await`. */
export const setupEventReminders = (): void => {
  checks.listen();
  eventRemindersItem.watch(() => {
    void checks.check(KEY);
  });
  storage.watch(GAME_EVENTS_KEY, () => {
    void checks.check(KEY);
  });
  void checks.check(KEY);
};
