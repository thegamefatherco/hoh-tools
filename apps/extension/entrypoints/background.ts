import type { CityEvent } from "@hoh-tools/gamedata/proto/city-events";

import { setupEventReminders } from "@/lib/alerts/event-reminders";
import { saveQueues, setupQueueAlerts } from "@/lib/alerts/queue-alerts";
import { recordCapture } from "@/lib/capture-log";
import { CAPTURE_MESSAGE } from "@/lib/game-cities";
import { GAME_URL_PATTERNS } from "@/lib/game-urls";
import { readCapturedEvents, saveCities } from "@/lib/save-cities";
import { saveEquipment } from "@/lib/save-equipment";
import { saveEvents } from "@/lib/save-events";
import { saveHunt } from "@/lib/save-hunt";
import { saveNegotiation } from "@/lib/save-negotiation";

/** Game pages: the side panel and the toolbar button are enabled on these tabs only. */
const GAME_URL =
  /^https?:\/\/(?:[^/]+\.)?(?:heroesgame|heroesofhistorygame)\.com\//u;
const PANEL_PATH = "sidepanel.html";

/** Enables the panel and the button on game tabs, and disables (and closes) them elsewhere. */
const syncTab = async (
  tabId: number,
  url: string | undefined
): Promise<void> => {
  const isGame = url !== undefined && GAME_URL.test(url);
  if (isGame) {
    await Promise.all([
      browser.sidePanel.setOptions({ enabled: true, path: PANEL_PATH, tabId }),
      browser.action.enable(tabId),
    ]);
    return;
  }
  await Promise.all([
    browser.sidePanel.setOptions({ enabled: false, tabId }),
    browser.action.disable(tabId),
  ]);
};

/** Off by default everywhere; game tabs opt in. */
const configure = async (): Promise<void> => {
  await Promise.all([
    browser.sidePanel.setOptions({ enabled: false }),
    browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }),
    browser.action.disable(),
  ]);
  const gameTabs = await browser.tabs.query({
    url: [...GAME_URL_PATTERNS],
  });
  await Promise.all(
    gameTabs.map((tab) =>
      tab.id === undefined ? Promise.resolve() : syncTab(tab.id, tab.url)
    )
  );
};

const updateCities = async (
  server: string,
  events: readonly CityEvent[]
): Promise<void> => {
  try {
    await saveCities(server, events);
  } catch (error) {
    console.error("[hoh-tools] Could not save the city", error);
  }
};

const updateQueues = async (
  server: string,
  events: readonly CityEvent[]
): Promise<void> => {
  try {
    await saveQueues(server, events);
  } catch (error) {
    console.error("[hoh-tools] Could not save the queues", error);
  }
};

const saveCityChanges = async (payload: unknown): Promise<void> => {
  try {
    const captured = readCapturedEvents(payload);
    if (captured !== null) {
      const { events, server } = captured;
      await Promise.all([
        updateCities(server, events),
        updateQueues(server, events),
      ]);
    }
  } catch (error) {
    console.error("[hoh-tools] Could not read the city from the game", error);
  }
};

const saveCapture = async (payload: unknown): Promise<void> => {
  // First: it queues its updates before anything is awaited, so changes apply in the game's order.
  const cityChanges = saveCityChanges(payload);
  try {
    await recordCapture(payload);
  } catch (error) {
    console.error("[hoh-tools] Could not record a game call", error);
  }
  try {
    await saveEquipment(payload);
  } catch (error) {
    console.error("[hoh-tools] Could not read equipment from the game", error);
  }
  try {
    await saveEvents(payload);
  } catch (error) {
    console.error("[hoh-tools] Could not read events from the game", error);
  }
  try {
    await saveHunt(payload);
  } catch (error) {
    console.error(
      "[hoh-tools] Could not read the Treasure Hunt from the game",
      error
    );
  }
  try {
    await saveNegotiation(payload);
  } catch (error) {
    console.error(
      "[hoh-tools] Could not read the negotiation from the game",
      error
    );
  }
  await cityChanges;
};

/** Responses the content script captured from the game (see entrypoints/content.ts). */
const listenForCaptures = (): void => {
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const isCapture =
      typeof message === "object" &&
      message !== null &&
      (message as { type?: unknown }).type === CAPTURE_MESSAGE &&
      sender.id === browser.runtime.id &&
      sender.tab !== undefined;
    if (isCapture) {
      void saveCapture((message as { payload: unknown }).payload);
    }
  });
};

export default defineBackground(() => {
  listenForCaptures();
  setupQueueAlerts();
  setupEventReminders();

  // Firefox has no side panel API: there the panel is a sidebar, available on every site.
  if (browser.sidePanel === undefined) {
    return;
  }

  browser.runtime.onInstalled.addListener(() => {
    void configure();
  });
  browser.runtime.onStartup.addListener(() => {
    void configure();
  });
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url !== undefined || changeInfo.status === "complete") {
      void syncTab(tabId, tab.url);
    }
  });
});
