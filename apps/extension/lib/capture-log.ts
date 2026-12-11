import { listPushTypes } from "@hoh-tools/protobufs/equipment-events";
import { ProxyEvent, StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

/**
 * A debug recorder for game calls: while it is on, the background keeps every captured call
 * (request and response bodies, base64) so it can be exported and decoded offline with
 * `packages/protobufs/scripts/decode-capture.ts`. Used to learn what the game sends when the
 * player equips, sells or levels up equipment.
 */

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
const MAX_ENTRIES = 500;

export const asCaptureLog = (value: unknown): CaptureLogEntry[] =>
  Array.isArray(value) ? (value as CaptureLogEntry[]) : [];

const sizeOf = (entry: CaptureLogEntry): number =>
  (entry.request?.length ?? 0) + (entry.response?.length ?? 0) + 200;

/** Appends an entry, dropping the oldest ones to stay within the budget. */
export const appendCaptureEntry = (
  log: readonly CaptureLogEntry[],
  entry: CaptureLogEntry
): CaptureLogEntry[] => {
  const next = [...log, entry];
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
  return {
    at: Date.now(),
    event,
    method,
    pathname,
    pushTypes: listPushTypes(response),
    request:
      request !== undefined && request.length <= MAX_BODY_LENGTH
        ? request
        : undefined,
    response:
      event !== ProxyEvent.STARTUP && response.length <= MAX_BODY_LENGTH
        ? response
        : undefined,
    responseLength: response.length,
    server,
  };
};

// Captures arrive in bursts; writes are chained so none overwrites another.
let pending: Promise<void> = Promise.resolve();

const append = async (
  previous: Promise<void>,
  entry: CaptureLogEntry
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous write failed on its own; this one goes ahead.
  }
  const log = asCaptureLog(await storage.getItem(CAPTURE_LOG_KEY));
  await storage.setItem(CAPTURE_LOG_KEY, appendCaptureEntry(log, entry));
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
  const write = append(pending, entry);
  pending = write;
  await write;
};
