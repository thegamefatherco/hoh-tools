/** Match patterns of the game's pages, as `browser.tabs.query` takes them. */
export const GAME_URL_PATTERNS = [
  "*://*.heroesgame.com/*",
  "*://*.heroesofhistorygame.com/*",
] as const;
