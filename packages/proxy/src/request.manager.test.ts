import { describe, expect, test } from "bun:test";

import { toBase64 } from "./base64.ts";
import { ProxyEvent } from "./enums.ts";
import { findWatchedEvent } from "./managers/request.manager.ts";

describe("toBase64", () => {
  test("matches the platform encoder, across chunk boundaries", () => {
    const bytes = new Uint8Array(100_000).map((_value, index) => index % 256);
    expect(toBase64(bytes.buffer)).toBe(Buffer.from(bytes).toString("base64"));
  });

  test("encodes an empty body", () => {
    expect(toBase64(new ArrayBuffer(0))).toBe("");
  });
});

describe("findWatchedEvent", () => {
  const rules = {
    paths: {
      "/game/startup": { event: ProxyEvent.STARTUP },
      "/game/wakeup": { event: ProxyEvent.WAKEUP },
    },
    prefixes: [{ event: ProxyEvent.GAME, prefix: "/game/" }],
  };

  test("an exact path wins over a prefix", () => {
    expect(findWatchedEvent(rules, "/game/startup")).toBe(ProxyEvent.STARTUP);
    expect(findWatchedEvent(rules, "/game/wakeup")).toBe(ProxyEvent.WAKEUP);
  });

  test("other game calls match the prefix", () => {
    expect(findWatchedEvent(rules, "/game/equipment/sell")).toBe(
      ProxyEvent.GAME
    );
  });

  test("everything else is ignored", () => {
    expect(findWatchedEvent(rules, "/assets/bundle.js")).toBeUndefined();
    expect(findWatchedEvent({ paths: {} }, "/game/startup")).toBeUndefined();
  });
});
