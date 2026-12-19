import { readNegotiationGame } from "@hoh-tools/gamedata/proto/negotiation-events";
import type { NegotiationGameUpdate } from "@hoh-tools/gamedata/proto/negotiation-events";
import { StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

/** The latest negotiation game the game sent, with where and when it was read. */
export type StoredNegotiation = NegotiationGameUpdate & {
  readAt: number;
  server: string;
};

export const GAME_NEGOTIATION_KEY =
  `local:${StorageKey.NEGOTIATION_GAME}` as const;

const NEGOTIATION_PREFIX = "/game/negotiation-game/";
const BATCH_PATH = "/game/batch";
const WAKEUP_PATH = "/game/wakeup";

/** What storage holds, or null when it holds something else. */
export const asStoredNegotiation = (
  value: unknown
): StoredNegotiation | null =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { gameId?: unknown }).gameId === "string" &&
  Array.isArray((value as { turns?: unknown }).turns)
    ? (value as StoredNegotiation)
    : null;

/** Keeps the negotiation game of a start, turn or wakeup response. Runs in the background. */
export const saveNegotiation = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const { pathname, response, server } = parsed.data;
  const carriesNegotiation =
    pathname.startsWith(NEGOTIATION_PREFIX) ||
    pathname === BATCH_PATH ||
    pathname === WAKEUP_PATH;
  if (!carriesNegotiation) {
    return;
  }
  const game = readNegotiationGame(response);
  if (game === null) {
    return;
  }
  const stored: StoredNegotiation = { ...game, readAt: Date.now(), server };
  await storage.setItem(GAME_NEGOTIATION_KEY, stored);
};
