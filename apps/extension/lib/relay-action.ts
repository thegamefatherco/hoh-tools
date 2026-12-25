import { ActionStatus, ProxyEventSource } from "@hoh-tools/proxy/enums";
import { actionResultMessageSchema } from "@hoh-tools/proxy/types";
import type {
  ActionMessage,
  ActionResult,
  GameAction,
} from "@hoh-tools/proxy/types";

/** The runtime message that asks a game tab's content script to send an action. */
export const ACTION_MESSAGE = "hoh-tools:action";

/** An action sent this long ago without an answer may or may not have happened. */
const TIMEOUT_MS = 30_000;

/** Hands an action to the injected script and waits for what became of it. */
export const relayAction = (action: GameAction): Promise<ActionResult> => {
  const { promise, resolve } = Promise.withResolvers<ActionResult>();
  const id = crypto.randomUUID();

  const onMessage = (event: MessageEvent<unknown>): void => {
    if (event.source !== window) {
      return;
    }
    const parsed = actionResultMessageSchema.safeParse(event.data);
    if (parsed.success && parsed.data.id === id) {
      const { httpStatus, response, status } = parsed.data;
      resolve({ httpStatus, response, status });
    }
  };
  window.addEventListener("message", onMessage);
  const timer = setTimeout(() => {
    resolve({ status: ActionStatus.TIMEOUT });
  }, TIMEOUT_MS);

  const message: ActionMessage = {
    ...action,
    id,
    source: ProxyEventSource.HOH_TOOLS_ACTION,
  };
  window.postMessage(message, location.origin);

  return promise.finally(() => {
    clearTimeout(timer);
    window.removeEventListener("message", onMessage);
  });
};
