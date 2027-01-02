import type { CityEvent } from "@hoh-tools/gamedata/proto/city-events";

import { createQueuedUpdater } from "../queued-update";
import { createAlertChecks } from "./alert-checks";
import { wantedGroups } from "./alert-filter";
import { alertId } from "./alert-id";
import { queueValues } from "./alert-text";
import { deliverAlerts } from "./deliver";
import {
  applyQueueEvents,
  EMPTY_QUEUE_STATE,
  nextCheckAt,
  takeDue,
} from "./queue-timers";
import type { DueGroup, QueueState } from "./queue-timers";
import { alertContent, leadTimesOf } from "./settings";
import { alertSettingsItem, queueTimersItem } from "./storage";

/** Follows the queues of each server and alerts when they finish. Runs in the background. */

const FEATURE = "queue";

const updateServers = createQueuedUpdater(queueTimersItem, "the queue timers");

/** Updates one server's queues. Resolves to the new state, or null when it wasn't saved. */
const updateQueue = async (
  server: string,
  update: (state: QueueState) => QueueState
): Promise<QueueState | null> => {
  let next = EMPTY_QUEUE_STATE;
  const isSaved = await updateServers((servers) => {
    const current = servers[server] ?? EMPTY_QUEUE_STATE;
    next = update(current);
    return next === current ? servers : { ...servers, [server]: next };
  });
  return isSaved ? next : null;
};

const checkServer = async (server: string): Promise<number | null> => {
  const settings = await alertSettingsItem.getValue();
  const leads = leadTimesOf(settings);
  let due: DueGroup[] = [];
  const state = await updateQueue(server, (current) => {
    const taken = takeDue(current, Date.now(), leads);
    ({ due } = taken);
    return taken.state;
  });
  if (state === null) {
    throw new Error("The queue timers were not saved");
  }
  const now = Date.now();
  await deliverAlerts(
    wantedGroups(due, settings).map((group) => ({
      ...alertContent(settings, group.kind, queueValues(group, server, now)),
      // One id per city and kind, so a newer alert replaces the previous one.
      id: alertId(FEATURE, server, group.gameId, group.kind),
    }))
  );
  return nextCheckAt(state, leads);
};

const checks = createAlertChecks(FEATURE, "the queues", checkServer, async () =>
  Object.keys(await queueTimersItem.getValue())
);

/** Updates the queues with what a game call changed. */
export const saveQueues = async (
  server: string,
  events: readonly CityEvent[]
): Promise<void> => {
  const state = await updateQueue(server, (current) =>
    applyQueueEvents(current, events, Date.now())
  );
  if (state === null) {
    return;
  }
  try {
    // After the update, which has to queue before anything is awaited.
    const leads = leadTimesOf(await alertSettingsItem.getValue());
    await checks.schedule(server, nextCheckAt(state, leads));
  } catch (error) {
    console.error("[hoh-tools] Could not update the queue alarm", error);
    await checks.retry(server);
  }
};

/** Listens for alarms. Call it while the background starts, before any `await`. */
export const setupQueueAlerts = (): void => {
  checks.listen();
  // An early warning that is turned on or off moves the alarms.
  alertSettingsItem.watch(() => {
    void checks.checkAll();
  });
  void checks.checkAll();
};
