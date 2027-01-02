import { setupDelivery } from "@/lib/alerts/deliver";
import { setupEventReminders } from "@/lib/alerts/event-reminders";
import { saveQueues, setupQueueAlerts } from "@/lib/alerts/queue-alerts";
import {
  saveResources,
  setupResourceAlerts,
} from "@/lib/alerts/resource-alerts";
import { saveBattles } from "@/lib/battles/save-battles";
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

/** Runs a step of a capture on its own: one that fails must not keep the others from theirs. */
const attempt = async (
  label: string,
  run: () => Promise<void>
): Promise<void> => {
  try {
    await run();
  } catch (error) {
    console.error(`[hoh-tools] Could not ${label}`, error);
  }
};

const saveCityChanges = async (payload: unknown): Promise<void> => {
  const captured = readCapturedEvents(payload);
  if (captured !== null) {
    const { events, server } = captured;
    await Promise.all([
      attempt("save the city", () => saveCities(server, events)),
      attempt("save the queues", () => saveQueues(server, events)),
    ]);
  }
};

/**
 * What is kept of each game call. All of them start at once and in this order, so each must queue
 * its update before it awaits anything: that keeps the changes in the game's order. To keep
 * something new, add it here.
 */
const CAPTURE_HANDLERS: readonly {
  /** In words, for the log: "Could not …". */
  label: string;
  save: (payload: unknown) => Promise<void>;
}[] = [
  { label: "read the city from the game", save: saveCityChanges },
  { label: "record a game call", save: recordCapture },
  { label: "read equipment from the game", save: saveEquipment },
  { label: "read events from the game", save: saveEvents },
  { label: "read resources from the game", save: saveResources },
  { label: "read battles from the game", save: saveBattles },
  { label: "read the Treasure Hunt from the game", save: saveHunt },
  { label: "read the negotiation from the game", save: saveNegotiation },
];

const saveCapture = async (payload: unknown): Promise<void> => {
  await Promise.all(
    CAPTURE_HANDLERS.map(({ label, save }) =>
      attempt(label, () => save(payload))
    )
  );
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
  setupDelivery();
  setupQueueAlerts();
  setupEventReminders();
  setupResourceAlerts();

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
