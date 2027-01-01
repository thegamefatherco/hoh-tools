/**
 * Alarms and notifications are shared by all features, so their ids say whose they are and which
 * server they are about.
 */
const SEPARATOR = "|";

export type AlertFeature = "event" | "queue";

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
