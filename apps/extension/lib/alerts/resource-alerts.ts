import { readResourceEvents } from "@hoh-tools/gamedata/proto/resource-events";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

import { createQueuedUpdater } from "../queued-update";
import { asStoredEvents, GAME_EVENTS_KEY } from "../save-events";
import { createAlertChecks } from "./alert-checks";
import { resourceAlertId } from "./alert-definitions";
import { alertId } from "./alert-id";
import { deliverAlerts } from "./deliver";
import { checkResources, resourceValues } from "./resource-checks";
import type { DueResource } from "./resource-checks";
import { applyResourceEvents, EMPTY_RESOURCE_STATE } from "./resource-state";
import { alertContent } from "./settings";
import {
  alertSettingsItem,
  resourceStatesItem,
  watchedResourcesItem,
} from "./storage";

/** Follows the resources of each server and alerts at their limits. Runs in the background. */

const FEATURE = "resource";

const updateStates = createQueuedUpdater(resourceStatesItem, "the resources");
const updateWatched = createQueuedUpdater(
  watchedResourcesItem,
  "the sent resource alerts"
);

const checkServer = async (server: string): Promise<number | null> => {
  const [settings, states, storedEvents] = await Promise.all([
    alertSettingsItem.getValue(),
    resourceStatesItem.getValue(),
    storage.getItem(GAME_EVENTS_KEY),
  ]);
  const state = states[server];
  if (state === undefined) {
    return null;
  }
  const now = Date.now();
  const { events } = asStoredEvents(storedEvents)[server] ?? {};
  let due: DueResource[] = [];
  let nextAt: number | null = null;
  // Saved before they are shown, so checks that run at once don't alert twice.
  const isSaved = await updateWatched((servers) => {
    const previous = servers[server] ?? {};
    const result = checkResources(state, settings, previous, events, now);
    ({ due, nextAt } = result);
    const isSame = JSON.stringify(previous) === JSON.stringify(result.watched);
    return isSame ? servers : { ...servers, [server]: result.watched };
  });
  if (!isSaved) {
    throw new Error("The sent resource alerts were not saved");
  }
  await deliverAlerts(
    due.map((entry) => ({
      ...alertContent(
        settings,
        resourceAlertId(entry.resource.id),
        resourceValues(state, entry, server, now)
      ),
      id: alertId(FEATURE, server, entry.resource.id),
    }))
  );
  return nextAt;
};

const checks = createAlertChecks(
  FEATURE,
  "the resources",
  checkServer,
  async () => Object.keys(await resourceStatesItem.getValue())
);

/** Updates the resources with what a game call says about them. */
export const saveResources = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const { response, server } = parsed.data;
  const events = readResourceEvents(response);
  let hasChanged = false;
  await updateStates((servers) => {
    const current = servers[server] ?? EMPTY_RESOURCE_STATE;
    const next = applyResourceEvents(current, events, Date.now());
    hasChanged = next !== current;
    return hasChanged ? { ...servers, [server]: next } : servers;
  });
  if (hasChanged) {
    await checks.check(server);
  }
};

/** Listens for alarms. Call it while the background starts, before any `await`. */
export const setupResourceAlerts = (): void => {
  checks.listen();
  alertSettingsItem.watch(() => {
    void checks.checkAll();
  });
  // An event that starts makes its resource count.
  storage.watch(GAME_EVENTS_KEY, () => {
    void checks.checkAll();
  });
  void checks.checkAll();
};
