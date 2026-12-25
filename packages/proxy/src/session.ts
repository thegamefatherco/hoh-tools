/**
 * How the game authenticates its calls, per server, so actions can be sent the same way. It holds
 * the player's auth token: it stays in this module, in the page's memory, and must never be
 * posted, stored or logged.
 */
export interface GameSession {
  credentials: RequestCredentials;
  headers: Readonly<Record<string, string>>;
  /** Where the server's calls go: "https://un1.heroesgame.com". */
  origin: string;
}

const TOKEN_HEADER = "x-auth-token";
const GAME_PREFIX = "/game/";

/**
 * Headers the game sets on every call, with the same value each time. The two that change,
 * `x-action-at` and `x-request-id`, are made per action; those of single calls are left out.
 */
const SESSION_HEADERS = [
  "accept",
  "authorization",
  "content-type",
  "x-appstore",
  TOKEN_HEADER,
  "x-clientversion",
  "x-os",
  "x-platform",
] as const;

const sessions = new Map<string, GameSession>();

/** First label of a game host: "un1". */
export const serverOf = (url: URL): string =>
  url.hostname.split(".")[0]?.toLowerCase() ?? "";

/** Keeps the headers of a game call that succeeded; calls without an auth token are ignored. */
export const rememberSession = (
  url: URL,
  headers: Headers,
  credentials: RequestCredentials
): void => {
  if (!(url.pathname.startsWith(GAME_PREFIX) && headers.has(TOKEN_HEADER))) {
    return;
  }
  const kept: Record<string, string> = {};
  for (const name of SESSION_HEADERS) {
    const value = headers.get(name);
    if (value !== null) {
      kept[name] = value;
    }
  }
  sessions.set(serverOf(url), {
    credentials,
    headers: kept,
    origin: url.origin,
  });
};

export const findSession = (server: string): GameSession | undefined =>
  sessions.get(server);
