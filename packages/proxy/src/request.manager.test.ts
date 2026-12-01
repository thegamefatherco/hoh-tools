import { describe, expect, test } from "bun:test";

import { toBase64 } from "./managers/request.manager.ts";

describe("toBase64", () => {
  test("matches the platform encoder, across chunk boundaries", () => {
    const bytes = new Uint8Array(100_000).map((_value, index) => index % 256);
    expect(toBase64(bytes.buffer)).toBe(Buffer.from(bytes).toString("base64"));
  });

  test("encodes an empty body", () => {
    expect(toBase64(new ArrayBuffer(0))).toBe("");
  });
});
