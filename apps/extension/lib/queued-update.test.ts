import { expect, spyOn, test } from "bun:test";

import { createQueuedUpdater } from "./queued-update";
import type { UpdatableItem } from "./queued-update";

const YIELD_MS = 1;

/** A storage item whose reads and writes yield, so overlapping updates would interleave. */
const fakeItem = <T>(
  initial: T
): UpdatableItem<T> & { current: () => T; writes: () => number } => {
  let value = initial;
  let writes = 0;
  return {
    current: () => value,
    getValue: async () => {
      await Bun.sleep(YIELD_MS);
      return value;
    },
    setValue: async (next) => {
      await Bun.sleep(YIELD_MS);
      value = next;
      writes += 1;
    },
    writes: () => writes,
  };
};

test("applies concurrent updates one after another", async () => {
  const item = fakeItem<Record<string, number>>({});
  const update = createQueuedUpdater(item, "test values");
  await Promise.all([
    update((current) => ({ ...current, a: 1 })),
    update((current) => ({ ...current, b: 2 })),
    update((current) => ({ ...current, c: 3 })),
  ]);
  expect(item.current()).toEqual({ a: 1, b: 2, c: 3 });
});

test("an unchanged value isn't written", async () => {
  const item = fakeItem({ a: 1 });
  const update = createQueuedUpdater(item, "test values");
  expect(await update((current) => current)).toBe(true);
  expect(item.writes()).toBe(0);
});

test("a failed update doesn't block the next one", async () => {
  const errors = spyOn(console, "error").mockImplementation(() => {
    // Expected: the failing update is logged.
  });
  const item = fakeItem(0);
  const update = createQueuedUpdater(item, "a counter");
  const results = await Promise.all([
    update(() => {
      throw new Error("Broken update");
    }),
    update((current) => current + 1),
  ]);
  expect(results).toEqual([false, true]);
  expect(item.current()).toBe(1);
  expect(errors).toHaveBeenCalledTimes(1);
  errors.mockRestore();
});
