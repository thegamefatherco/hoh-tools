import { z } from "zod";

import { ActionStatus, ProxyEvent, ProxyEventSource } from "./enums.ts";

/** A captured response, as the proxy hands it to its handlers. */
export interface ExtractedData {
  method: string;
  /** The request body, when the page sent one that can be read. */
  request?: ArrayBuffer;
  response: ArrayBuffer;
  url: URL;
}

/** Response paths to forward, by URL pathname. */
export type WatchedPaths = Readonly<Record<string, { event: ProxyEvent }>>;

/** Which responses to forward: exact pathnames first, then the first matching prefix. */
export interface WatchRules {
  paths: WatchedPaths;
  prefixes?: readonly { event: ProxyEvent; prefix: string }[];
}

/**
 * The message the injected (page) script posts to the content script. Any script on the page
 * can post messages, so the content script validates it.
 */
export const proxyMessageSchema = z.object({
  event: z.enum(ProxyEvent),
  method: z.string().optional(),
  pathname: z.string(),
  /** The request body, base64, when the page sent one that could be read. */
  request: z.string().optional(),
  /** The response body, base64. */
  response: z.string(),
  /** First label of the game host, for example "un0". */
  server: z.string(),
  source: z.literal(ProxyEventSource.HOH_TOOLS),
});

export type ProxyMessage = z.infer<typeof proxyMessageSchema>;

/** The only game calls the extension may send. */
export const ACTION_PATHS = [
  "/game/equipment/equip",
  "/game/equipment/sell",
  "/game/equipment/unequip",
  "/game/pin/toggle",
] as const;

/** A game action to send from the game page. */
export const gameActionSchema = z.object({
  /** The request body, base64. */
  body: z.string(),
  pathname: z.enum(ACTION_PATHS),
  /** First label of the game host, for example "un1". */
  server: z.string(),
});

export type GameAction = z.infer<typeof gameActionSchema>;

/** The message the content script posts to the injected script. */
export const actionMessageSchema = gameActionSchema.extend({
  id: z.string(),
  source: z.literal(ProxyEventSource.HOH_TOOLS_ACTION),
});

export type ActionMessage = z.infer<typeof actionMessageSchema>;

export const actionResultSchema = z.object({
  /** HTTP status, when the game answered. */
  httpStatus: z.number().optional(),
  /** The response body, base64, when the game answered. */
  response: z.string().optional(),
  status: z.enum(ActionStatus),
});

export type ActionResult = z.infer<typeof actionResultSchema>;

/** The injected script's answer to an action message with the same id. */
export const actionResultMessageSchema = actionResultSchema.extend({
  id: z.string(),
  source: z.literal(ProxyEventSource.HOH_TOOLS_ACTION_RESULT),
});

export type ActionResultMessage = z.infer<typeof actionResultMessageSchema>;
