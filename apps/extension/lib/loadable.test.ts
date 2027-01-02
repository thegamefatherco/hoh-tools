import { expect, spyOn, test } from "bun:test";

import { followSource, joinLoadables } from "./loadable";
import type { Loadable, StoredSource } from "./loadable";

/** A source whose reads and changes the test decides. */
const fakeSource = (
  read: () => Promise<number>
): StoredSource<number> & {
  change: (value: number) => void;
  expire: () => void;
} => {
  let onValue: ((value: number) => void) | null = null;
  let onStale: (() => void) | null = null;
  return {
    change: (value) => onValue?.(value),
    expire: () => onStale?.(),
    label: "the number",
    read,
    watch: (value, stale) => {
      onValue = value;
      onStale = stale;
      return () => {
        onValue = null;
        onStale = null;
      };
    },
  };
};

test("goes from a read to ready, then follows changes", async () => {
  const states: Loadable<number>[] = [];
  const source = fakeSource(async () => await Promise.resolve(1));
  const stop = followSource(source, (state) => states.push(state));
  await Bun.sleep(0);
  source.change(2);
  stop();
  source.change(3);
  expect(states).toEqual([
    { status: "ready", value: 1 },
    { status: "ready", value: 2 },
  ]);
});

test("says that a read failed, but keeps a value it already has", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {
    // Expected.
  });
  const states: Loadable<number>[] = [];
  const source = fakeSource(
    async () => await Promise.reject(new Error("blocked"))
  );
  const stop = followSource(source, (state) => states.push(state));
  await Bun.sleep(0);
  source.change(1);
  source.expire();
  await Bun.sleep(0);
  stop();
  expect(states).toEqual([{ status: "failed" }, { status: "ready", value: 1 }]);
  expect(log).toHaveBeenCalledTimes(2);
  log.mockRestore();
});

test("joins states: failed first, then loading, then all values", () => {
  const one = { status: "ready", value: 1 } as const;
  const loading = { status: "loading" } as const;
  const failed = { status: "failed" } as const;
  expect(joinLoadables({ one, two: loading })).toEqual(loading);
  expect(joinLoadables({ failed, loading })).toEqual(failed);
  expect(joinLoadables({ one, two: one })).toEqual({
    status: "ready",
    value: { one: 1, two: 1 },
  });
});
