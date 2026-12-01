import type { ExtractedData } from "./types.ts";

/**
 * Patches the page's `fetch` and `XMLHttpRequest` so responses can be read as they arrive.
 * It runs in the page's own JavaScript world (an injected script), never in the extension.
 * Port of the tesla proxy: handlers all run, and only responses the filter accepts are read.
 */

type Handler = (data: ExtractedData) => void;

const handlers: Handler[] = [];
const requestUrls = new WeakMap<
  XMLHttpRequest,
  { method: string; url: string }
>();
let shouldCapture: (url: URL) => boolean = () => false;
let isPatched = false;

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

function onXhrLoad(this: XMLHttpRequest): void {
  const url = toUrl(this.responseURL);
  if (
    url === null ||
    !shouldCapture(url) ||
    !(this.response instanceof ArrayBuffer)
  ) {
    return;
  }
  emit({
    method: requestUrls.get(this)?.method ?? "GET",
    response: this.response,
    url,
  });
}

const patchXhr = (): void => {
  const { open: originalOpen, send: originalSend } = XMLHttpRequest.prototype;

  XMLHttpRequest.prototype.open = function open(
    this: XMLHttpRequest,
    ...args: Parameters<XMLHttpRequest["open"]>
  ): void {
    const [method, url] = args;
    requestUrls.set(this, { method, url: String(url) });
    Reflect.apply(originalOpen, this, args);
  } as XMLHttpRequest["open"];

  XMLHttpRequest.prototype.send = function send(
    this: XMLHttpRequest,
    ...args: Parameters<XMLHttpRequest["send"]>
  ): void {
    this.addEventListener("load", onXhrLoad, { passive: true });
    Reflect.apply(originalSend, this, args);
  };
};

/** Reads a copy of a fetch response; failures are logged, never thrown at the game. */
const captureFetch = async (
  method: string,
  response: Response
): Promise<void> => {
  const url = toUrl(response.url);
  if (url === null || !response.ok || !shouldCapture(url)) {
    return;
  }
  try {
    emit({ method, response: await response.clone().arrayBuffer(), url });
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
    const response: Response = await Reflect.apply(originalFetch, this, args);
    const [input, init] = args;
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    // The game gets its response right away; the copy is read on the side.
    void captureFetch(method, response);
    return response;
  }
  // Bun's types add `preconnect`; the page's fetch is what gets replaced here.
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
