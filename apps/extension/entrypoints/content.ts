import { ProxyEventSource } from "@hoh-tools/proxy/enums";

import { CAPTURE_MESSAGE } from "@/lib/game-cities";

const isProxyMessage = (data: unknown): boolean =>
  typeof data === "object" &&
  data !== null &&
  (data as { source?: unknown }).source === ProxyEventSource.HOH_TOOLS;

const forward = async (payload: unknown): Promise<void> => {
  try {
    await browser.runtime.sendMessage({ payload, type: CAPTURE_MESSAGE });
  } catch (error) {
    console.error("[hoh-tools] Could not forward a game response", error);
  }
};

/**
 * Injects the proxy into the game page before the game starts and forwards what it captures
 * to the background, which decodes and stores it (lib/save-startup.ts). Kept tiny on purpose:
 * it runs in the game page.
 */
export default defineContentScript({
  main: async () => {
    window.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (event.source !== window || !isProxyMessage(event.data)) {
        return;
      }
      void forward(event.data);
    });
    await injectScript("/injected.js");
  },
  matches: ["*://*.heroesgame.com/*", "*://*.heroesofhistorygame.com/*"],
  runAt: "document_start",
});
