import { listPushTypes } from "@hoh-tools/gamedata/proto/equipment-events";
import { ProxyEvent, StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

/** Exports decode offline with `packages/gamedata/scripts/decode-capture.ts`. */

/** One recorded game call. */
export interface CaptureLogEntry {
  at: number;
  event: ProxyEvent;
  method?: string;
  pathname: string;
  /** Push types the response carried ("EquipmentPush", …), kept even when the body isn't. */
  pushTypes: string[];
  /** Request body, base64; absent when there was none or it couldn't be read. */
  request?: string;
  /** Response body, base64; left out when it is too large to keep (see `responseLength`). */
  response?: string;
  /** Length of the response's base64, kept even when the body is left out. */
  responseLength: number;
  server: string;
}

/** The file "Export" writes. */
export interface CaptureLogFile {
  entries: CaptureLogEntry[];
  exportedAt: string;
  version: 1;
}

export const CAPTURE_LOG_KEY = `local:${StorageKey.CAPTURE_LOG}` as const;
export const CAPTURE_LOG_ENABLED_KEY =
  `local:${StorageKey.CAPTURE_LOG_ENABLED}` as const;

/** `browser.storage.local` holds 10 MB; the log stays well under it, next to the other data. */
const LOG_BUDGET = 6_000_000;
/** Bodies above this (the startup response) are recorded without their content. */
const MAX_BODY_LENGTH = 1_000_000;
/** Battles carry every opponent's line-up, and replays every hit. */
const MAX_BATTLE_BODY_LENGTH = 5_000_000;
const BATTLE_PREFIX = "/game/battle/";
const MAX_ENTRIES = 500;

export const asCaptureLog = (value: unknown): CaptureLogEntry[] =>
  Array.isArray(value) ? (value as CaptureLogEntry[]) : [];

const sizeOf = (entry: CaptureLogEntry): number =>
  (entry.request?.length ?? 0) + (entry.response?.length ?? 0) + 200;

/** Appends entries, dropping the oldest ones to stay within the budget. */
export const appendCaptureEntries = (
  log: readonly CaptureLogEntry[],
  entries: readonly CaptureLogEntry[]
): CaptureLogEntry[] => {
  const next = [...log, ...entries];
  let total = 0;
  for (const kept of next) {
    total += sizeOf(kept);
  }
  let start = 0;
  while (
    start < next.length - 1 &&
    (total > LOG_BUDGET || next.length - start > MAX_ENTRIES)
  ) {
    total -= sizeOf(next[start] as CaptureLogEntry);
    start += 1;
  }
  return next.slice(start);
};

const toEntry = (payload: unknown): CaptureLogEntry | null => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }
  const { event, method, pathname, request, response, server } = parsed.data;
  const maxLength = pathname.startsWith(BATTLE_PREFIX)
    ? MAX_BATTLE_BODY_LENGTH
    : MAX_BODY_LENGTH;
  return {
    at: Date.now(),
    event,
    method,
    pathname,
    pushTypes: listPushTypes(response),
    request:
      request !== undefined && request.length <= maxLength
        ? request
        : undefined,
    response:
      event !== ProxyEvent.STARTUP && response.length <= maxLength
        ? response
        : undefined,
    responseLength: response.length,
    server,
  };
};

// Captures arrive in bursts, and every write saves the whole log (up to 6 MB). Writes are chained so
// none overwrites another, and what arrives during one is saved together by the next.
let pending: Promise<void> = Promise.resolve();
let waiting: CaptureLogEntry[] = [];
/** The write that will save what is waiting; null while nothing waits. */
let nextWrite: Promise<void> | null = null;

const saveWaiting = async (previous: Promise<void>): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous write failed on its own; this one goes ahead.
  }
  const entries = waiting;
  waiting = [];
  nextWrite = null;
  const log = asCaptureLog(await storage.getItem(CAPTURE_LOG_KEY));
  await storage.setItem(CAPTURE_LOG_KEY, appendCaptureEntries(log, entries));
};

/** Records a captured game call when recording is on. Runs in the background. */
export const recordCapture = async (payload: unknown): Promise<void> => {
  if ((await storage.getItem(CAPTURE_LOG_ENABLED_KEY)) !== true) {
    return;
  }
  const entry = toEntry(payload);
  if (entry === null) {
    return;
  }
  waiting.push(entry);
  if (nextWrite === null) {
    nextWrite = saveWaiting(pending);
    pending = nextWrite;
  }
  await nextWrite;
};
