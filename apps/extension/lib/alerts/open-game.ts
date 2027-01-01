import { GAME_URL_PATTERNS, gamePageHost } from "../game-urls";

/** Shows the tab the server's game was last played in, else opens the game. */
export const openGame = async (server: string): Promise<void> => {
  const host = gamePageHost(server);
  try {
    const open = await browser.tabs.query({ url: [...GAME_URL_PATTERNS] });
    const tabs = open.toSorted(
      (left, right) => (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0)
    );
    const tab = tabs.find(({ url }) => url?.includes(`//${host}.`));
    if (tab?.id === undefined) {
      await browser.tabs.create({
        url: `https://${host}.heroesofhistorygame.com/`,
      });
      return;
    }
    await browser.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await browser.windows.update(tab.windowId, { focused: true });
    }
  } catch (error) {
    console.error("[hoh-tools] Could not open the game", error);
  }
};
