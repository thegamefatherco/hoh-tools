import { expect, test } from "bun:test";

import { textOf } from "./alert-text";

const group = { cityId: "Capital", gameId: "7", kind: "production" as const };

test("names what is ready, the city and the world", () => {
  expect(textOf({ ...group, count: 12 }, "un1")).toEqual({
    message: "Capital · un1",
    title: "12 productions ready",
  });
  expect(
    textOf(
      { cityId: "Arabia_Petra", count: 1, gameId: "8", kind: "expansion" },
      "un1"
    )
  ).toEqual({ message: "Arabia · Petra · un1", title: "1 expansion ready" });
  expect(textOf({ ...group, cityId: undefined, count: 2 }, "un1").message).toBe(
    "Your city · un1"
  );
});
