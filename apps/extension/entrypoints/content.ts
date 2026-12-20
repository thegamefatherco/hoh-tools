import { ActionStatus, ProxyEventSource } from "@hoh-tools/proxy/enums";
import { gameActionSchema } from "@hoh-tools/proxy/types";
import type { ActionResult } from "@hoh-tools/proxy/types";

import { CAPTURE_MESSAGE } from "@/lib/game-cities";
import { ACTION_MESSAGE, relayAction } from "@/lib/relay-action";

const isProxyMessage = (data: unknown): data is { server?: unknown } =>
  typeof data === "object" &&
  data !== null &&
  (data as { source?: unknown }).source === ProxyEventSource.HOH_TOOLS;

/** Servers this page has called: the only ones it can send actions to. */
const calledServers = new Set<unknown>();

/** Answers the tools' actions; `undefined` leaves other messages to other listeners. */
const onRuntimeMessage = (
  message: unknown,
  sender: { id?: string }
): Promise<ActionResult> | undefined => {
  const isAction =
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === ACTION_MESSAGE &&
    sender.id === browser.runtime.id;
  if (!isAction) {
    return undefined;
  }
  const parsed = gameActionSchema.safeParse(
    (message as { action?: unknown }).action
  );
  if (!parsed.success) {
    return Promise.resolve({ status: ActionStatus.FAILED });
  }
  return calledServers.has(parsed.data.server)
    ? relayAction(parsed.data)
    : Promise.resolve({ status: ActionStatus.NO_SESSION });
};

const forward = async (payload: unknown): Promise<void> => {
  try {
    await browser.runtime.sendMessage({ payload, type: CAPTURE_MESSAGE });
  } catch (error) {
    console.error("[hoh-tools] Could not forward a game response", error);
  }
};

export default defineContentScript({
  main: async () => {
    window.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (event.source !== window || !isProxyMessage(event.data)) {
        return;
      }
      calledServers.add(event.data.server);
      void forward(event.data);
    });
    browser.runtime.onMessage.addListener(onRuntimeMessage);
    await injectScript("/injected.js");
  },
  matches: ["*://*.heroesgame.com/*", "*://*.heroesofhistorygame.com/*"],
  runAt: "document_start",
});
