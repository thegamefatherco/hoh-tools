import { ProxyEventSource } from "../enums.ts";
import { onProxyData, setProxyFilter } from "../index.ts";
import type { ExtractedData, ProxyMessage, WatchedPaths } from "../types.ts";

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

/**
 * Forwards the watched responses to the content script with `window.postMessage`
 * (the injected script can't reach the extension APIs itself).
 */
export const initializeRequestManager = (watchedPaths: WatchedPaths): void => {
  setProxyFilter((url) => Object.hasOwn(watchedPaths, url.pathname));
  onProxyData((data: ExtractedData) => {
    const watched = watchedPaths[data.url.pathname];
    if (watched === undefined) {
      return;
    }
    const message: ProxyMessage = {
      event: watched.event,
      pathname: data.url.pathname,
      response: toBase64(data.response),
      server: serverOf(data.url),
      source: ProxyEventSource.HOH_TOOLS,
    };
    window.postMessage(message, location.origin);
  });
};
