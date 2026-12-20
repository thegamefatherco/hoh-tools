import { snapshotBody, snapshotFetchBody } from "./body.ts";
import { rememberSession } from "./session.ts";
import type { ExtractedData } from "./types.ts";

/**
 * Runs in the page's own JavaScript world. Accepted responses also copy the request body:
 * equipment actions answer with an empty body.
 */

type Handler = (data: ExtractedData) => void;

const handlers: Handler[] = [];
const requestUrls = new WeakMap<
  XMLHttpRequest,
  { headers: Headers; method: string; url: string }
>();
const requestBodies = new WeakMap<
  XMLHttpRequest,
  Promise<ArrayBuffer | undefined>
>();
let shouldCapture: (url: URL) => boolean = () => false;
let isPatched = false;

/** Successful HTTP statuses, as `Response.ok` counts them. */
const OK_FROM = 200;
const OK_BEFORE = 300;

const toUrl = (value: string | URL): URL | null => {
  try {
    return new URL(value, location.href);
  } catch {
    return null;
  }
};

const emit = (data: ExtractedData): void => {
  for (const handler of handlers) {
    try {
      handler(data);
    } catch (error) {
      console.error("[hoh-tools] A proxy handler failed", error);
    }
  }
};

/** Subscribes to captured responses. */
export const onProxyData = (handler: Handler): void => {
  if (!handlers.includes(handler)) {
    handlers.push(handler);
  }
};

export const offProxyData = (handler: Handler): void => {
  const index = handlers.indexOf(handler);
  if (index !== -1) {
    handlers.splice(index, 1);
  }
};

/** Which responses are read; the others are never touched (reading costs memory). */
export const setProxyFilter = (filter: (url: URL) => boolean): void => {
  shouldCapture = filter;
};

const emitXhr = async (xhr: XMLHttpRequest, url: URL): Promise<void> => {
  const response = xhr.response as ArrayBuffer;
  emit({
    method: requestUrls.get(xhr)?.method ?? "GET",
    request: await requestBodies.get(xhr),
    response,
    url,
  });
};

function onXhrLoad(this: XMLHttpRequest): void {
  const url = toUrl(this.responseURL);
  if (
    url === null ||
    this.status < OK_FROM ||
    this.status >= OK_BEFORE ||
    !shouldCapture(url)
  ) {
    return;
  }
  const headers = requestUrls.get(this)?.headers;
  if (headers !== undefined) {
    rememberSession(
      url,
      headers,
      this.withCredentials ? "include" : "same-origin"
    );
  }
  if (!(this.response instanceof ArrayBuffer)) {
    return;
  }
  void emitXhr(this, url);
}

const patchXhr = (): void => {
  const {
    open: originalOpen,
    send: originalSend,
    setRequestHeader: originalSetRequestHeader,
  } = XMLHttpRequest.prototype;

  XMLHttpRequest.prototype.open = function open(
    this: XMLHttpRequest,
    ...args: Parameters<XMLHttpRequest["open"]>
  ): void {
    const [method, url] = args;
    requestUrls.set(this, {
      headers: new Headers(),
      method,
      url: String(url),
    });
    Reflect.apply(originalOpen, this, args);
  } as XMLHttpRequest["open"];

  XMLHttpRequest.prototype.setRequestHeader = function setRequestHeader(
    this: XMLHttpRequest,
    name: string,
    value: string
  ): void {
    Reflect.apply(originalSetRequestHeader, this, [name, value]);
    requestUrls.get(this)?.headers.set(name, value);
  };

  XMLHttpRequest.prototype.send = function send(
    this: XMLHttpRequest,
    ...args: Parameters<XMLHttpRequest["send"]>
  ): void {
    this.addEventListener("load", onXhrLoad, { passive: true });
    const opened = requestUrls.get(this);
    const url = opened === undefined ? null : toUrl(opened.url);
    if (url !== null && shouldCapture(url)) {
      requestBodies.set(this, snapshotBody(args[0]));
    }
    Reflect.apply(originalSend, this, args);
  };
};

/** The headers and credentials a fetch call was made with; `null` when they can't be read. */
const readFetchOptions = (
  input: RequestInfo | URL,
  init: RequestInit | undefined
): { credentials: RequestCredentials; headers: Headers } | null => {
  const request = input instanceof Request ? input : undefined;
  try {
    return {
      credentials: init?.credentials ?? request?.credentials ?? "same-origin",
      headers: new Headers(init?.headers ?? request?.headers),
    };
  } catch {
    return null;
  }
};

/** Reads a copy of a fetch response; failures are logged, never thrown at the game. */
const captureFetch = async (
  method: string,
  response: Response,
  request: Promise<ArrayBuffer | undefined> | undefined,
  options: ReturnType<typeof readFetchOptions>
): Promise<void> => {
  const url = toUrl(response.url);
  if (url === null || !response.ok || !shouldCapture(url)) {
    return;
  }
  if (options !== null) {
    rememberSession(url, options.headers, options.credentials);
  }
  try {
    const body = await response.clone().arrayBuffer();
    emit({ method, request: await request, response: body, url });
  } catch (error) {
    console.error("[hoh-tools] Could not read a response", error);
  }
};

const patchFetch = (): void => {
  const originalFetch = globalThis.fetch;

  async function patchedFetch(
    this: unknown,
    ...args: Parameters<typeof globalThis.fetch>
  ): Promise<Response> {
    const [input, init] = args;
    const requestUrl = toUrl(input instanceof Request ? input.url : input);
    // Copied before the original fetch, which consumes a Request's body.
    const isCaptured = requestUrl !== null && shouldCapture(requestUrl);
    const request = isCaptured ? snapshotFetchBody(input, init) : undefined;
    const options = isCaptured ? readFetchOptions(input, init) : null;
    const response: Response = await Reflect.apply(originalFetch, this, args);
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    // The game gets its response right away; the copy is read on the side.
    void captureFetch(method, response, request, options);
    return response;
  }
  globalThis.fetch = patchedFetch as typeof globalThis.fetch;
};

/** Patches `fetch` and `XMLHttpRequest` once. */
export const initializeProxy = (): void => {
  if (isPatched) {
    return;
  }
  isPatched = true;
  patchXhr();
  patchFetch();
};
