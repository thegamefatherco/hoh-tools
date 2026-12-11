import { describe, expect, test } from "bun:test";

import { snapshotBody, snapshotFetchBody } from "./body.ts";

const bytesOf = (buffer: ArrayBuffer | undefined): number[] =>
  buffer === undefined ? [] : [...new Uint8Array(buffer)];

describe("snapshotBody", () => {
  test("copies a typed array view, not the whole underlying buffer", async () => {
    const backing = new Uint8Array([9, 1, 2, 3, 9]);
    const copy = snapshotBody(backing.subarray(1, 4));
    backing[2] = 77;
    expect(bytesOf(await copy)).toEqual([1, 2, 3]);
  });

  test("copies an ArrayBuffer before the page can change it", async () => {
    const { buffer } = new Uint8Array([4, 5]);
    const copy = snapshotBody(buffer);
    new Uint8Array(buffer)[0] = 0;
    expect(bytesOf(await copy)).toEqual([4, 5]);
  });

  test("reads strings and blobs", async () => {
    expect(bytesOf(await snapshotBody("ab"))).toEqual([97, 98]);
    expect(
      bytesOf(await snapshotBody(new Blob([new Uint8Array([7])])))
    ).toEqual([7]);
  });

  test("leaves out bodies it can't read", async () => {
    expect(await snapshotBody()).toBeUndefined();
    expect(await snapshotBody(new FormData())).toBeUndefined();
  });
});

describe("snapshotFetchBody", () => {
  test("prefers init.body", async () => {
    const body = await snapshotFetchBody("https://x.test/a", {
      body: new Uint8Array([1]),
    });
    expect(bytesOf(body)).toEqual([1]);
  });

  test("reads a Request without consuming it", async () => {
    const request = new Request("https://x.test/a", {
      body: new Uint8Array([3, 4]),
      method: "POST",
    });
    expect(bytesOf(await snapshotFetchBody(request))).toEqual([3, 4]);
    expect(request.bodyUsed).toBe(false);
  });

  test("gives nothing for a GET", async () => {
    expect(await snapshotFetchBody("https://x.test/a")).toBeUndefined();
  });
});
