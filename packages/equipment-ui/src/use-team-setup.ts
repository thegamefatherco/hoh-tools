import { useCallback, useMemo, useState } from "react";

import { EMPTY_SETUP, parseSetup } from "./team-model.ts";
import type { TeamSetup } from "./team-model.ts";

const STORAGE_PREFIX = "hoh-tools.team-setup.";

const storageKey = (server: string): string => `${STORAGE_PREFIX}${server}`;

const load = (server: string | null): TeamSetup => {
  if (server === null) {
    return EMPTY_SETUP;
  }
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(server));
    return raw === null || raw === undefined
      ? EMPTY_SETUP
      : parseSetup(JSON.parse(raw));
  } catch {
    // Storage blocked or a damaged entry: start fresh.
    return EMPTY_SETUP;
  }
};

const save = (server: string, setup: TeamSetup): void => {
  try {
    globalThis.localStorage?.setItem(storageKey(server), JSON.stringify(setup));
  } catch {
    // Storage full or blocked: the setup still works for this session.
  }
};

/** The server of the last team another tool handed over, until the optimizer opens on it. */
let handedOver: string | null = null;

/** Places a team in a battle for the team optimizer to show when it opens next. */
export const handOverTeam = (
  server: string,
  team: Pick<TeamSetup, "slots" | "stageId">
): void => {
  save(server, { ...load(server), ...team, difficulty: "Normal" });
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
): [TeamSetup, (update: (setup: TeamSetup) => TeamSetup) => void] => {
  const [state, setState] = useState(() => ({
    server,
    setup: load(server),
  }));
  // After a server switch, the saved setup of the new server until the first change.
  const saved = useMemo(() => load(server), [server]);
  const current = state.server === server ? state.setup : saved;

  const update = useCallback(
    (change: (setup: TeamSetup) => TeamSetup) => {
      setState((previous) => {
        const base = previous.server === server ? previous.setup : load(server);
        const next = change(base);
        if (server !== null) {
          save(server, next);
        }
        return { server, setup: next };
      });
    },
    [server]
  );

  return [current, update];
};
