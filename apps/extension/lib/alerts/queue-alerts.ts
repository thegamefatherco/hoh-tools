import type { CityEvent } from "@hoh-tools/gamedata/proto/city-events";

import { createQueuedUpdater } from "../queued-update";
import { wantedGroups } from "./alert-filter";
import { alertId, serverOf } from "./alert-id";
import { textOf } from "./alert-text";
import { openGame } from "./open-game";
import {
  applyQueueEvents,
  EMPTY_QUEUE_STATE,
  nextCheckAt,
  takeDue,
} from "./queue-timers";
import type { DueGroup, QueueState } from "./queue-timers";
import { leadTimesOf } from "./settings";
import type { AlertSettings } from "./settings";
import { showAlerts } from "./show-alert";
import { alertSettingsItem, queueTimersItem } from "./storage";

/** Follows the queues of each server and alerts when they finish. Runs in the background. */

const FEATURE = "queue";
const RETRY_DELAY_MINUTES = 0.5;

const updateServers = createQueuedUpdater(queueTimersItem, "the queue timers");

const retryCheck = async (server: string): Promise<void> => {
  try {
    // Keep the normal timer alarm independent of a retry.
    await browser.alarms.create(alertId(FEATURE, server, "retry"), {
      delayInMinutes: RETRY_DELAY_MINUTES,
    });
  } catch (error) {
    console.error("[hoh-tools] Could not schedule another queue check", error);
  }
};

/** Updates one server's queues and sets its alarm to match. */
const updateQueue = async (
  server: string,
  update: (state: QueueState) => QueueState
): Promise<boolean> => {
  let next = EMPTY_QUEUE_STATE;
  const isSaved = await updateServers((servers) => {
    const current = servers[server] ?? EMPTY_QUEUE_STATE;
    next = update(current);
    return next === current ? servers : { ...servers, [server]: next };
  });
  if (!isSaved) {
    return false;
  }
  try {
    // After the update, which has to queue before anything is awaited.
    const leads = leadTimesOf(await alertSettingsItem.getValue());
    const checkAt = nextCheckAt(next, leads);
    await (checkAt === null
      ? browser.alarms.clear(alertId(FEATURE, server))
      : browser.alarms.create(alertId(FEATURE, server), { when: checkAt }));
  } catch (error) {
    console.error("[hoh-tools] Could not update the queue alarm", error);
    await retryCheck(server);
  }
  return true;
};

const alertAbout = async (
  server: string,
  due: readonly DueGroup[],
  settings: AlertSettings
): Promise<void> => {
  const now = Date.now();
  await showAlerts(
    wantedGroups(due, settings).map((group) => ({
      ...textOf(group, server, now),
      // One id per city and kind, so a newer alert replaces the previous one.
      id: alertId(FEATURE, server, group.gameId, group.kind),
      soundId: settings.rules[group.kind].soundId,
    })),
    settings.volume
  );
};

const checkServer = async (server: string): Promise<void> => {
  try {
    const settings = await alertSettingsItem.getValue();
    let due: DueGroup[] = [];
    const isSaved = await updateQueue(server, (state) => {
      const taken = takeDue(state, Date.now(), leadTimesOf(settings));
      ({ due } = taken);
      return taken.state;
    });
    if (!isSaved) {
      await retryCheck(server);
      return;
    }
    if (due.length > 0) {
      await alertAbout(server, due, settings);
    }
  } catch (error) {
    console.error("[hoh-tools] Could not check the queues", error);
    await retryCheck(server);
  }
};

/** Browsers can drop alarms when they close, and queues finish meanwhile. */
const checkAllServers = async (): Promise<void> => {
  try {
    const servers = Object.keys(await queueTimersItem.getValue());
    await Promise.all(servers.map(checkServer));
  } catch (error) {
    console.error("[hoh-tools] Could not read the queues", error);
  }
};

/** Updates the queues with what a game call changed. */
export const saveQueues = async (
  server: string,
  events: readonly CityEvent[]
): Promise<void> => {
  await updateQueue(server, (state) =>
    applyQueueEvents(state, events, Date.now())
  );
};

/** Listens for alarms and clicks. Call it while the background starts, before any `await`. */
export const setupQueueAlerts = (): void => {
  browser.alarms.onAlarm.addListener(({ name }) => {
    const server = serverOf(FEATURE, name);
    if (server !== null) {
      void checkServer(server);
    }
  });
  browser.notifications.onClicked.addListener((id) => {
    const server = serverOf(FEATURE, id);
    if (server !== null) {
      void browser.notifications.clear(id);
      void openGame(server);
    }
  });
  // An early warning that is turned on or off moves the alarms.
  alertSettingsItem.watch(() => {
    void checkAllServers();
  });
  void checkAllServers();
};
