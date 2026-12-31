import type { CityEvent } from "@hoh-tools/gamedata/proto/city-events";

import { GAME_URL_PATTERNS, gamePageHost } from "../game-urls";
import { createQueuedUpdater } from "../queued-update";
import { textOf } from "./alert-text";
import { playSound } from "./play-sound";
import {
  applyQueueEvents,
  EMPTY_QUEUE_STATE,
  nextCheckAt,
  takeDue,
} from "./queue-timers";
import type { DueGroup, QueueState } from "./queue-timers";
import type { AlertSettings } from "./settings";
import { alertSettingsItem, alertSoundsItem, queueTimersItem } from "./storage";

/** Follows the queues of each server and alerts when they finish. Runs in the background. */

const SEPARATOR = "|";
/** Alarms and notifications are shared by all features, so their ids say whose they are. */
const ID_PREFIX = "queue";
const RETRY_DELAY_MINUTES = 0.5;

const idOf = (server: string, ...parts: string[]): string =>
  [ID_PREFIX, server, ...parts].join(SEPARATOR);

/** The server in an id made by `idOf`, or null for another feature's id. */
const serverOf = (id: string): string | null => {
  const [prefix, server] = id.split(SEPARATOR);
  return prefix === ID_PREFIX && server !== undefined ? server : null;
};

const updateServers = createQueuedUpdater(queueTimersItem, "the queue timers");

const retryCheck = async (server: string): Promise<void> => {
  try {
    // Keep the normal timer alarm independent of a retry.
    await browser.alarms.create(idOf(server, "retry"), {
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
  const checkAt = nextCheckAt(next);
  try {
    await (checkAt === null
      ? browser.alarms.clear(idOf(server))
      : browser.alarms.create(idOf(server), { when: checkAt }));
  } catch (error) {
    console.error("[hoh-tools] Could not update the queue alarm", error);
    await retryCheck(server);
  }
  return true;
};

/** Plays each sound once. Resolves to the ids of those that started. */
const playSounds = async (
  soundIds: ReadonlySet<string>,
  volume: number
): Promise<ReadonlySet<string>> => {
  const started = new Set<string>();
  if (soundIds.size === 0) {
    return started;
  }
  try {
    const sounds = await alertSoundsItem.getValue();
    await Promise.all(
      [...soundIds].map(async (id) => {
        const sound = sounds[id];
        // None when the player deleted it.
        if (sound !== undefined && (await playSound(sound.dataUrl, volume))) {
          started.add(id);
        }
      })
    );
  } catch (error) {
    console.error("[hoh-tools] Could not play the alerts' sounds", error);
  }
  return started;
};

const notify = async (
  server: string,
  group: DueGroup,
  hasOwnSound: boolean
): Promise<void> => {
  try {
    // One id per city and kind, so a newer alert replaces the previous one.
    await browser.notifications.create(idOf(server, group.gameId, group.kind), {
      ...textOf(group, server),
      iconUrl: browser.runtime.getURL("/icon/128.png"),
      type: "basic",
      // Only where offscreen pages exist (Chrome): Firefox doesn't document this option.
      ...(hasOwnSound && browser.offscreen !== undefined && { silent: true }),
    });
  } catch (error) {
    console.error("[hoh-tools] Could not show a notification", error);
  }
};

const alertAbout = async (
  server: string,
  due: readonly DueGroup[],
  { isPaused, rules, volume }: AlertSettings
): Promise<void> => {
  const groups = isPaused ? [] : due.filter(({ kind }) => rules[kind].isOn);
  const soundIds = groups.flatMap(({ kind }) => rules[kind].soundId ?? []);
  // First, so an alert whose sound doesn't play still makes the browser's own.
  const started = await playSounds(new Set(soundIds), volume);
  await Promise.all(
    groups.map((group) =>
      notify(server, group, started.has(rules[group.kind].soundId ?? ""))
    )
  );
};

const checkServer = async (server: string): Promise<void> => {
  try {
    const settings = await alertSettingsItem.getValue();
    let due: DueGroup[] = [];
    const isSaved = await updateQueue(server, (state) => {
      const taken = takeDue(state, Date.now());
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

/** Shows the tab the server's game was last played in, else opens the game. */
const openGame = async (server: string): Promise<void> => {
  const host = gamePageHost(server);
  try {
    const open = await browser.tabs.query({ url: [...GAME_URL_PATTERNS] });
    const tabs = open.toSorted(
      (left, right) => (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0)
    );
    const tab = tabs.find(({ url }) => url?.includes(`//${host}.`));
    if (tab?.id === undefined) {
      await browser.tabs.create({
        url: `https://${host}.heroesofhistorygame.com/`,
      });
      return;
    }
    await browser.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await browser.windows.update(tab.windowId, { focused: true });
    }
  } catch (error) {
    console.error("[hoh-tools] Could not open the game", error);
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
    const server = serverOf(name);
    if (server !== null) {
      void checkServer(server);
    }
  });
  browser.notifications.onClicked.addListener((id) => {
    const server = serverOf(id);
    if (server !== null) {
      void browser.notifications.clear(id);
      void openGame(server);
    }
  });
  void checkAllServers();
};
