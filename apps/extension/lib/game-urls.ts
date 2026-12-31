/** Match patterns of the game's pages, as `browser.tabs.query` takes them. */
export const GAME_URL_PATTERNS = [
  "*://*.heroesgame.com/*",
  "*://*.heroesofhistorygame.com/*",
] as const;

const WORLD_NUMBER = /\d+$/u;

/**
 * First label of the host the game is played on. Its calls go to the player's world ("un1"), but
 * the page itself is on the market's world 0 ("un0").
 */
export const gamePageHost = (server: string): string =>
  server.replace(WORLD_NUMBER, "0");
