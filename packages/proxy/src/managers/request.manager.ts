import { ProxyEventSource } from "../enums.ts";
import type { ProxyEvent } from "../enums.ts";
import { onProxyData, setProxyFilter } from "../index.ts";
import type { ExtractedData, ProxyMessage, WatchRules } from "../types.ts";

const CHUNK = 0x80_00;

/** Base64 of a binary body, in chunks so large responses don't overflow the call stack. */
export const toBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += CHUNK) {
    parts.push(String.fromCodePoint(...bytes.subarray(start, start + CHUNK)));
  }
  return btoa(parts.join(""));
};

const serverOf = (url: URL): string =>
  url.hostname.split(".")[0]?.toLowerCase() ?? "";

/** The event a pathname is forwarded as, or `undefined` when it isn't watched. */
export const findWatchedEvent = (
  rules: WatchRules,
  pathname: string
): ProxyEvent | undefined => {
  if (Object.hasOwn(rules.paths, pathname)) {
    return rules.paths[pathname]?.event;
  }
  return rules.prefixes?.find((rule) => pathname.startsWith(rule.prefix))
    ?.event;
};

/**
 * Forwards the watched responses (with their request bodies) to the content script with
 * `window.postMessage` (the injected script can't reach the extension APIs itself).
 */
export const initializeRequestManager = (rules: WatchRules): void => {
  setProxyFilter((url) => findWatchedEvent(rules, url.pathname) !== undefined);
  onProxyData((data: ExtractedData) => {
    const event = findWatchedEvent(rules, data.url.pathname);
    if (event === undefined) {
      return;
    }
    const message: ProxyMessage = {
      event,
      method: data.method,
      pathname: data.url.pathname,
      request: data.request === undefined ? undefined : toBase64(data.request),
      response: toBase64(data.response),
      server: serverOf(data.url),
      source: ProxyEventSource.HOH_TOOLS,
    };
    window.postMessage(message, location.origin);
  });
};
