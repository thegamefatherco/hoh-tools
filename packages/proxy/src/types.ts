import { z } from "zod";

import { ProxyEvent, ProxyEventSource } from "./enums.ts";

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
