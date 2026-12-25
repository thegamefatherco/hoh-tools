import { toBase64 } from "../base64.ts";
import { ProxyEventSource } from "../enums.ts";
import type { ProxyEvent } from "../enums.ts";
import { onProxyData, setProxyFilter } from "../index.ts";
import { serverOf } from "../session.ts";
import type { ExtractedData, ProxyMessage, WatchRules } from "../types.ts";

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
