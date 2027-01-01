import { createQueuedUpdater } from "../queued-update";
import { asStoredEvents, GAME_EVENTS_KEY } from "../save-events";
import { alertId, serverOf } from "./alert-id";
import { openGame } from "./open-game";
import { checkReminders, reminderText } from "./reminder-schedule";
import type { DueReminder } from "./reminder-schedule";
import { removePastReminders } from "./reminder-store";
import { showAlerts } from "./show-alert";
import {
  alertSettingsItem,
  eventRemindersItem,
  sentRemindersItem,
} from "./storage";

/** Reminds the player of events they asked for. Runs in the background. */

const FEATURE = "event";
/** One alarm for all servers; its id only has to be the feature's. */
const ALARM = alertId(FEATURE, "next");
const RETRY_ALARM = alertId(FEATURE, "retry");
const RETRY_DELAY_MINUTES = 0.5;

const updateSent = createQueuedUpdater(
  sentRemindersItem,
  "the sent event reminders"
);

const remind = async (due: readonly DueReminder[]): Promise<void> => {
  const { isPaused, reminderSoundId, volume } =
    await alertSettingsItem.getValue();
  if (isPaused || due.length === 0) {
    return;
  }
  const now = Date.now();
  await showAlerts(
    due.map((reminder) => ({
      ...reminderText(reminder, now),
      id: alertId(FEATURE, reminder.server, reminder.event.id, reminder.point),
      soundId: reminderSoundId,
    })),
    volume
  );
};

const check = async (): Promise<void> => {
  try {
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
    await (nextAt === null
      ? browser.alarms.clear(ALARM)
      : browser.alarms.create(ALARM, { when: nextAt }));
    await remind(due);
    await removePastReminders(servers);
  } catch (error) {
    console.error("[hoh-tools] Could not check the event reminders", error);
    await browser.alarms.create(RETRY_ALARM, {
      delayInMinutes: RETRY_DELAY_MINUTES,
    });
  }
};

/** Listens for alarms and clicks. Call it while the background starts, before any `await`. */
export const setupEventReminders = (): void => {
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (name === ALARM || name === RETRY_ALARM) {
      void check();
    }
  });
  browser.notifications.onClicked.addListener((id) => {
    const server = serverOf(FEATURE, id);
    if (server !== null) {
      void browser.notifications.clear(id);
      void openGame(server);
    }
  });
  eventRemindersItem.watch(() => {
    void check();
  });
  storage.watch(GAME_EVENTS_KEY, () => {
    void check();
  });
  void check();
};
