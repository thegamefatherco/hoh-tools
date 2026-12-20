import { afterEach, beforeAll, describe, expect, mock, test } from "bun:test";

import { toBase64 } from "./base64.ts";
import { ActionStatus, ProxyEventSource } from "./enums.ts";
import { initializeProxy, setProxyFilter } from "./index.ts";
import {
  actionTime,
  initializeActionManager,
  sendAction,
} from "./managers/action.manager.ts";
import type { ActionResultMessage } from "./types.ts";

const TOKEN = "secret-token";
const GAME_HEADERS = {
  accept: "application/x-protobuf",
  authorization: "Basic",
  "content-type": "application/x-protobuf",
  "x-action-at": "2026-12-19T16:16:13.0077456Z",
  "x-appstore": "None",
  "x-auth-token": TOKEN,
  "x-clientversion": "1.60.4",
  "x-known-event-definitions": "only on some calls",
  "x-os": "Browser",
  "x-platform": "Browser",
  "x-request-id": "ebd9d877-a0b9-459c-871c-70f8f7996969",
};
const BODY = toBase64(new Uint8Array([8, 1]).buffer);
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;
const ACTION_AT = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z$/u;

let status = 200;
const network = mock((input: string, init?: RequestInit): Promise<Response> => {
  const response = new Response(new Uint8Array([1, 2]), { status });
  Object.defineProperty(response, "url", { value: input });
  return Promise.resolve(init === undefined ? response.clone() : response);
});

class FakeXhr {
  headers: string[] = [];
  listener: (() => void) | undefined;
  response = new ArrayBuffer(0);
  responseURL = "";
  status = 200;
  withCredentials = true;
  addEventListener(_type: string, listener: () => void): void {
    this.listener = listener;
  }
  open(_method: string, url: string): void {
    this.responseURL = url;
  }
  send(): void {
    if (this.listener !== undefined) {
      Reflect.apply(this.listener, this, []);
    }
  }
  setRequestHeader(name: string): void {
    this.headers.push(name);
  }
}

const posted: unknown[] = [];
const listeners: ((event: unknown) => void)[] = [];
const fakeWindow = {
  addEventListener: (_type: string, listener: (event: unknown) => void) => {
    listeners.push(listener);
  },
  postMessage: (message: unknown) => {
    posted.push(message);
  },
};

const settle = async (): Promise<void> => {
  await Bun.sleep(5);
};

const deliver = async (data: unknown): Promise<void> => {
  for (const listener of listeners) {
    listener({ data, source: fakeWindow });
  }
  await settle();
};

beforeAll(() => {
  Object.assign(globalThis, {
    XMLHttpRequest: FakeXhr,
    fetch: network,
    location: {
      href: "https://un0.heroesgame.com/",
      origin: "https://un0.heroesgame.com",
    },
    window: fakeWindow,
  });
  setProxyFilter((url) => url.pathname.startsWith("/game/"));
  initializeProxy();
  initializeActionManager();
});

afterEach(() => {
  status = 200;
  posted.length = 0;
  network.mockClear();
});

const gameFetch = async (
  server: string,
  headers: Record<string, string> = GAME_HEADERS
): Promise<void> => {
  await fetch(`https://${server}.heroesgame.com/game/pin/toggle`, {
    credentials: "include",
    headers,
    method: "POST",
  });
  await settle();
};

const lastCall = (): { init: RequestInit; url: string } => {
  const [url, init] = network.mock.calls.at(-1) ?? [];
  if (url === undefined || init === undefined) {
    throw new Error("Nothing was sent");
  }
  return { init, url };
};

const sell = (server: string) =>
  sendAction({ body: BODY, pathname: "/game/equipment/sell", server });

describe("actionTime", () => {
  test("has the seven decimals of a .NET timestamp", () => {
    const at = Date.UTC(2026, 11, 19, 16, 16, 13, 7);
    expect(actionTime(at + 0.75)).toBe("2026-12-19T16:16:13.0077500Z");
    expect(actionTime(at)).toBe("2026-12-19T16:16:13.0070000Z");
  });
});

describe("sendAction", () => {
  test("sends nothing without a session on the server", async () => {
    await gameFetch("un2", { accept: "application/x-protobuf" });
    network.mockClear();
    expect(await sell("un2")).toEqual({ status: ActionStatus.NO_SESSION });
    expect(network).not.toHaveBeenCalled();
  });

  test("a failed game call doesn't make a session", async () => {
    status = 401;
    await gameFetch("un3");
    expect(await sell("un3")).toEqual({ status: ActionStatus.NO_SESSION });
  });

  test("repeats the game's headers with a fresh id and time", async () => {
    await gameFetch("un1");
    network.mockClear();
    const result = await sell("un1");
    expect(result).toEqual({
      httpStatus: 200,
      response: toBase64(new Uint8Array([1, 2]).buffer),
      status: ActionStatus.OK,
    });
    const { init, url } = lastCall();
    expect(url).toBe("https://un1.heroesgame.com/game/equipment/sell");
    expect(init).toMatchObject({
      credentials: "include",
      method: "POST",
      mode: "cors",
    });
    expect([...(init.body as Uint8Array)]).toEqual([8, 1]);
    const {
      "x-action-at": at,
      "x-request-id": id,
      ...headers
    } = init.headers as Record<string, string>;
    expect(at).toMatch(ACTION_AT);
    expect(id).toMatch(UUID);
    expect(id).not.toBe(GAME_HEADERS["x-request-id"]);
    expect(headers).toEqual({
      accept: "application/x-protobuf",
      authorization: "Basic",
      "content-type": "application/x-protobuf",
      "x-appstore": "None",
      "x-auth-token": TOKEN,
      "x-clientversion": "1.60.4",
      "x-os": "Browser",
      "x-platform": "Browser",
    });
  });

  test("learns the session from XMLHttpRequest too", async () => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "https://zz1.heroesgame.com/game/equipment/equip");
    for (const [name, value] of Object.entries(GAME_HEADERS)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.send();
    expect((xhr as unknown as FakeXhr).headers).toHaveLength(
      Object.keys(GAME_HEADERS).length
    );
    const result = await sell("zz1");
    expect(result.status).toBe(ActionStatus.OK);
    expect(network.mock.calls[0]?.[1]?.credentials).toBe("include");
  });

  test("reports a refusal", async () => {
    await gameFetch("un1");
    status = 500;
    expect(await sell("un1")).toMatchObject({
      httpStatus: 500,
      status: ActionStatus.FAILED,
    });
  });
});

describe("action messages", () => {
  const message = {
    body: BODY,
    id: "a1",
    pathname: "/game/equipment/unequip",
    server: "un1",
    source: ProxyEventSource.HOH_TOOLS_ACTION,
  };

  test("answers with the same id and never posts the token", async () => {
    await gameFetch("un1");
    await deliver(message);
    const [result] = posted as ActionResultMessage[];
    expect(result).toMatchObject({
      id: "a1",
      source: ProxyEventSource.HOH_TOOLS_ACTION_RESULT,
      status: ActionStatus.OK,
    });
    expect(JSON.stringify(posted)).not.toContain(TOKEN);
  });

  test("ignores paths it may not send", async () => {
    await gameFetch("un1");
    network.mockClear();
    await deliver({ ...message, pathname: "/game/equipment/level-up" });
    await deliver({ ...message, pathname: "/game/shop/buy" });
    expect(network).not.toHaveBeenCalled();
    expect(posted).toEqual([]);
  });
});
