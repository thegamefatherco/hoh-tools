import { expect, spyOn, test } from "bun:test";

import { createSaveReporter } from "./save-report";

const FAILURE = "Could not save it.";

const reporter = (): {
  messages: string[];
  report: ReturnType<typeof createSaveReporter>;
} => {
  const messages: string[] = [];
  return {
    messages,
    report: createSaveReporter((failure) => messages.push(failure)),
  };
};

test("says nothing when the change was saved", async () => {
  const { messages, report } = reporter();
  expect(await report(Promise.resolve(true), FAILURE)).toBe(true);
  expect(await report(Promise.resolve(), FAILURE)).toBe(true);
  expect(messages).toEqual([]);
});

test("reports a change that resolved to not being saved", async () => {
  const { messages, report } = reporter();
  expect(await report(Promise.resolve(false), FAILURE)).toBe(false);
  expect(messages).toEqual([FAILURE]);
});

test("reports a change that threw, and logs why", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {
    // Expected.
  });
  const { messages, report } = reporter();
  expect(await report(Promise.reject(new Error("full")), FAILURE)).toBe(false);
  expect(messages).toEqual([FAILURE]);
  expect(log).toHaveBeenCalledTimes(1);
  log.mockRestore();
});
