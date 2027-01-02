/**
 * Alarms and notifications are shared by all features, so their ids say whose they are and which
 * server they are about.
 */
const SEPARATOR = "|";

export type AlertFeature =
  | "delivery"
  | "event"
  | "queue"
  | "resource"
  | "summary"
  | "test";

/** Notifications with these show the game when they are clicked. */
const GAME_FEATURES: readonly string[] = [
  "event",
  "queue",
  "resource",
  "summary",
] satisfies AlertFeature[];

export const alertId = (
  feature: AlertFeature,
  server: string,
  ...parts: string[]
): string => [feature, server, ...parts].join(SEPARATOR);

/** The server in an id made by `alertId`, or null for another feature's id. */
export const serverOf = (feature: AlertFeature, id: string): string | null => {
  const [owner, server] = id.split(SEPARATOR);
  return owner === feature && server !== undefined ? server : null;
};

/** The server of the game a notification is about, or null when it is about none. */
export const gameServerOf = (id: string): string | null => {
  const [owner = "", server] = id.split(SEPARATOR);
  return GAME_FEATURES.includes(owner) && server !== undefined ? server : null;
};
