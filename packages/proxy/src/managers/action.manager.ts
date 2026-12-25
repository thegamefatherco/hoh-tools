import { fromBase64, toBase64 } from "../base64.ts";
import { ActionStatus, ProxyEventSource } from "../enums.ts";
import { findSession } from "../session.ts";
import { actionMessageSchema } from "../types.ts";
import type {
  ActionMessage,
  ActionResult,
  ActionResultMessage,
  GameAction,
} from "../types.ts";

/** Digits the game's .NET timestamps have after the milliseconds. */
const SUB_MS_DIGITS = 4;

/** "2026-12-19T16:16:13.0077456Z": UTC with 100 ns digits, as the game writes it. */
export const actionTime = (epochMs: number): string => {
  const ms = Math.floor(epochMs);
  const rest = Math.floor((epochMs - ms) * 10 ** SUB_MS_DIGITS);
  const digits = String(rest).padStart(SUB_MS_DIGITS, "0");
  return new Date(ms).toISOString().replace("Z", `${digits}Z`);
};

/**
 * Sends an action as the game would: from its own page, with the headers of its last call. The
 * patched `fetch` captures the answer like any other, which updates the stored equipment.
 */
export const sendAction = async ({
  body,
  pathname,
  server,
}: GameAction): Promise<ActionResult> => {
  const session = findSession(server);
  if (session === undefined) {
    return { status: ActionStatus.NO_SESSION };
  }
  try {
    const response = await fetch(`${session.origin}${pathname}`, {
      body: fromBase64(body),
      credentials: session.credentials,
      headers: {
        ...session.headers,
        "x-action-at": actionTime(performance.timeOrigin + performance.now()),
        "x-request-id": crypto.randomUUID(),
      },
      method: "POST",
      mode: "cors",
    });
    return {
      httpStatus: response.status,
      response: toBase64(await response.arrayBuffer()),
      status: response.ok ? ActionStatus.OK : ActionStatus.FAILED,
    };
  } catch {
    return { status: ActionStatus.FAILED };
  }
};

const answer = async (message: ActionMessage): Promise<void> => {
  const result: ActionResultMessage = {
    ...(await sendAction(message)),
    id: message.id,
    source: ProxyEventSource.HOH_TOOLS_ACTION_RESULT,
  };
  window.postMessage(result, location.origin);
};

/** Sends the actions the content script posts; anything but the allowed paths is ignored. */
export const initializeActionManager = (): void => {
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (event.source !== window) {
      return;
    }
    const parsed = actionMessageSchema.safeParse(event.data);
    if (parsed.success) {
      void answer(parsed.data);
    }
  });
};
