/** Tags the page messages the injected script posts, so the content script ignores others. */
export enum ProxyEventSource {
  HOH_TOOLS = "hoh-tools",
}

/** What a watched response is. */
export enum ProxyEvent {
  STARTUP = "startup",
}

/** Keys in the extension's `browser.storage.local`. */
export enum StorageKey {
  /** Cities read from the game: `Record<cityId, StoredGameCity>`. */
  CITY_SNAPSHOTS = "city-snapshots",
}
