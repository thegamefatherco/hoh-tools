import { EMPTY_SETUP, parseSetup } from "./team-model.ts";
import type { TeamSetup } from "./team-model.ts";
import {
  loadServerState,
  saveServerState,
  useServerState,
} from "./use-server-state.ts";
import type { ServerStore } from "./use-server-state.ts";

const STORE: ServerStore<TeamSetup> = {
  empty: EMPTY_SETUP,
  parse: parseSetup,
  prefix: "hoh-tools.team-setup.",
};

/** The server of the last team another tool handed over, until the optimizer opens on it. */
let handedOver: string | null = null;

/** Places a team in a battle for the team optimizer to show when it opens next. */
export const handOverTeam = (
  server: string,
  team: Pick<TeamSetup, "slots" | "stageId">
): void => {
  saveServerState(STORE, server, {
    ...loadServerState(STORE, server),
    ...team,
    difficulty: "Normal",
  });
  handedOver = server;
};

/** The server the optimizer should open on, if a team was just handed over. */
export const handedOverServer = (): string | null => handedOver;

/**
 * The team optimizer's setup for a server, kept in `localStorage` so the last battle and team
 * are back when the panel reopens.
 */
export const useTeamSetup = (
  server: string | null
): [TeamSetup, (update: (setup: TeamSetup) => TeamSetup) => void] =>
  useServerState(STORE, server);
