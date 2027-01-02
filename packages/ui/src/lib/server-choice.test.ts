import { expect, test } from "bun:test";

import {
  chooseServer,
  chosenServer,
  serverToShow,
  watchServerChoice,
} from "./server-choice";

const READ_AT = { un1: 200, zz1: 300, zz2: 100 };

test("shows the server that was read last until one is picked", () => {
  expect(serverToShow(null, READ_AT)).toBe("zz1");
});

test("keeps the picked server, however old its data is", () => {
  expect(serverToShow("zz2", READ_AT)).toBe("zz2");
});

test("falls back when a tool has no data of the picked server", () => {
  expect(serverToShow("gone", READ_AT)).toBe("zz1");
  expect(serverToShow("gone", {})).toBeNull();
});

test("tells every tool about a pick until it stops listening", () => {
  let calls = 0;
  const stop = watchServerChoice(() => {
    calls += 1;
  });
  chooseServer("un1");
  expect(chosenServer()).toBe("un1");
  stop();
  chooseServer("zz1");
  expect(calls).toBe(1);
});
