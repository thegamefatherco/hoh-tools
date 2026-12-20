import type { GameActions } from "@hoh-tools/equipment-ui/game-actions";
import {
  encodeEquip,
  encodeSell,
  encodeToggleLock,
  encodeUnequip,
  readFailure,
} from "@hoh-tools/gamedata/proto/equipment-requests";
import type { EncodedRequest } from "@hoh-tools/gamedata/proto/equipment-requests";
import { ActionStatus } from "@hoh-tools/proxy/enums";
import { actionResultSchema } from "@hoh-tools/proxy/types";
import type { ActionResult, GameAction } from "@hoh-tools/proxy/types";

import { GAME_URL_PATTERNS } from "./game-urls";
import { ACTION_MESSAGE } from "./relay-action";

/** The tab that last sent an action for each server, to reload it. */
const actedTabs = new Map<string, number>();

/** Open game tabs, the last used one first. */
const gameTabIds = async (): Promise<number[]> => {
  const tabs = await browser.tabs.query({ url: [...GAME_URL_PATTERNS] });
  return tabs
    .toSorted(
      (left, right) => (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0)
    )
    .flatMap((tab) => (tab.id === undefined ? [] : [tab.id]));
};

const askTab = async (
  tabId: number,
  action: GameAction
): Promise<ActionResult> => {
  let answer: unknown;
  try {
    answer = await browser.tabs.sendMessage(tabId, {
      action,
      type: ACTION_MESSAGE,
    });
  } catch (error) {
    // No content script there: the tab was open before the extension was. Any other error can
    // come after the action left, so another tab must not send it again.
    const isUnreachable =
      error instanceof Error && error.message.includes("Receiving end");
    return {
      status: isUnreachable ? ActionStatus.NO_SESSION : ActionStatus.TIMEOUT,
    };
  }
  const parsed = actionResultSchema.safeParse(answer);
  return parsed.success ? parsed.data : { status: ActionStatus.TIMEOUT };
};

const failureText = ({ httpStatus, response }: ActionResult): string => {
  const reason =
    response === undefined || response === "" ? null : readFailure(response);
  if (httpStatus === undefined) {
    return "The connection failed. Reload the game and check before trying again.";
  }
  return `The game refused this (${httpStatus}). ${reason ?? ""}`.trim();
};

/** Sends an action from the tab that plays on the server; throws a readable error otherwise. */
const send = async (server: string, request: EncodedRequest): Promise<void> => {
  for (const tabId of await gameTabIds()) {
    // One tab at a time: only the one playing on the server may send it.
    // oxlint-disable-next-line no-await-in-loop
    const result = await askTab(tabId, { ...request, server });
    if (result.status === ActionStatus.NO_SESSION) {
      continue;
    }
    actedTabs.set(server, tabId);
    if (result.status === ActionStatus.TIMEOUT) {
      throw new Error(
        "No answer from the game. Reload it and check before trying again: this may have gone through."
      );
    }
    if (result.status === ActionStatus.FAILED) {
      throw new Error(failureText(result));
    }
    const refusal = readFailure(result.response ?? "");
    if (refusal !== null) {
      throw new Error(refusal);
    }
    return;
  }
  throw new Error(
    `Open or reload the game on ${server} in this browser, then try again.`
  );
};

/** The player's equipment actions, sent from the game's own page. */
export const gameActions: GameActions = {
  equip: (server, itemId, heroId) => send(server, encodeEquip(itemId, heroId)),
  reloadGame: async (server) => {
    const tabId = actedTabs.get(server);
    if (tabId !== undefined) {
      await browser.tabs.reload(tabId);
    }
  },
  sell: (server, itemIds) => send(server, encodeSell(itemIds)),
  setLocked: (server, itemId, locked) =>
    send(server, encodeToggleLock(itemId, locked)),
  unequip: (server, itemId) => send(server, encodeUnequip(itemId)),
};
