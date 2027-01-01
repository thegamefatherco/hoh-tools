import { afterAll, beforeAll, expect, test } from "bun:test";

import { ProxyEvent, ProxyEventSource } from "@hoh-tools/proxy/enums";

import {
  appendCaptureEntries,
  asCaptureLog,
  CAPTURE_LOG_ENABLED_KEY,
  CAPTURE_LOG_KEY,
  recordCapture,
} from "./capture-log";
import type { CaptureLogEntry } from "./capture-log";

const YIELD_MS = 1;
const MAX_ENTRIES = 500;

const entry = (at: number, response = ""): CaptureLogEntry => ({
  at,
  event: ProxyEvent.GAME,
  pathname: "/game/x",
  pushTypes: [],
  response,
  responseLength: response.length,
  server: "un1",
});
const timesOf = (log: readonly CaptureLogEntry[]): number[] =>
  log.map(({ at }) => at);

const stored = new Map<string, unknown>();
let writes = 0;
/** WXT's global, which tests don't have; reads and writes yield, so calls overlap. */
const fakeStorage = {
  getItem: async (key: string): Promise<unknown> => {
    await Bun.sleep(YIELD_MS);
    return stored.get(key) ?? null;
  },
  setItem: async (key: string, value: unknown): Promise<void> => {
    await Bun.sleep(YIELD_MS);
    stored.set(key, value);
    writes += 1;
  },
};

beforeAll(() => {
  Object.assign(globalThis, { storage: fakeStorage });
});
afterAll(() => {
  Reflect.deleteProperty(globalThis, "storage");
});

test("keeps the order and drops the oldest entries over the limit", () => {
  const log = Array.from({ length: MAX_ENTRIES }, (_value, at) => entry(at));
  const next = appendCaptureEntries(log, [entry(1000), entry(1001)]);
  expect(next).toHaveLength(MAX_ENTRIES);
  expect(timesOf(next).slice(0, 1)).toEqual([2]);
  expect(timesOf(next).slice(-2)).toEqual([1000, 1001]);
});

test("drops the oldest entries over the size budget", () => {
  const large = "A".repeat(2_500_000);
  const next = appendCaptureEntries(
    [entry(1, large), entry(2, large)],
    [entry(3, large)]
  );
  expect(timesOf(next)).toEqual([2, 3]);
});

test("a burst is saved whole, in order, in few writes", async () => {
  stored.set(CAPTURE_LOG_ENABLED_KEY, true);
  const paths = Array.from({ length: 20 }, (_value, index) => `/game/${index}`);
  await Promise.all(
    paths.map((pathname) =>
      recordCapture({
        event: ProxyEvent.GAME,
        pathname,
        response: "",
        server: "un1",
        source: ProxyEventSource.HOH_TOOLS,
      })
    )
  );
  const log = asCaptureLog(stored.get(CAPTURE_LOG_KEY));
  expect(log.map(({ pathname }) => pathname)).toEqual(paths);
  expect(writes).toBeLessThanOrEqual(2);
});
