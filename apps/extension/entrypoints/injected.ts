import { initializeProxy } from "@hoh-tools/proxy";
import { ProxyEvent } from "@hoh-tools/proxy/enums";
import { initializeRequestManager } from "@hoh-tools/proxy/managers/request.manager";
import type { WatchedPaths } from "@hoh-tools/proxy/types";

/** Set on the page's window once patched, so a reinjected script (dev reloads) doesn't patch twice. */
const PATCH_WINDOW_KEY = "__hohtools_proxy_patched";

const WATCHED_PATHS: WatchedPaths = {
  "/game/startup": { event: ProxyEvent.STARTUP },
};

/**
 * Runs in the game page's own JavaScript world (injected by the content script as
 * `/injected.js`): it reads the game's responses and posts the watched ones to the
 * content script. See `@hoh-tools/proxy`.
 */
export default defineUnlistedScript(() => {
  const page = window as unknown as Record<string, unknown>;
  if (page[PATCH_WINDOW_KEY]) {
    return;
  }
  page[PATCH_WINDOW_KEY] = true;
  initializeProxy();
  initializeRequestManager(WATCHED_PATHS);
});
