import { useCallback, useMemo, useState } from "react";

/** State kept in `localStorage`, one entry per game server. */
export interface ServerStore<State> {
  empty: State;
  /** Turns a saved value into a valid state, whatever was saved. */
  parse: (value: unknown) => State;
  /** Start of the storage key; the server's name follows. */
  prefix: string;
}

export const loadServerState = <State>(
  { empty, parse, prefix }: ServerStore<State>,
  server: string | null
): State => {
  if (server === null) {
    return empty;
  }
  try {
    const raw = globalThis.localStorage?.getItem(`${prefix}${server}`);
    return raw === null || raw === undefined ? empty : parse(JSON.parse(raw));
  } catch {
    // Storage blocked or a damaged entry: start fresh.
    return empty;
  }
};

export const saveServerState = <State>(
  { prefix }: ServerStore<State>,
  server: string,
  state: State
): void => {
  try {
    globalThis.localStorage?.setItem(
      `${prefix}${server}`,
      JSON.stringify(state)
    );
  } catch {
    // Storage full or blocked: the state still works for this session.
  }
};

/** Define `store` outside the component. */
export const useServerState = <State>(
  store: ServerStore<State>,
  server: string | null
): [State, (update: (state: State) => State) => void] => {
  const [held, setHeld] = useState(() => ({
    server,
    state: loadServerState(store, server),
  }));
  // After a server switch, the saved state of the new server until the first change.
  const saved = useMemo(() => loadServerState(store, server), [server, store]);
  const current = held.server === server ? held.state : saved;

  const update = useCallback(
    (change: (state: State) => State) => {
      setHeld((previous) => {
        const base =
          previous.server === server
            ? previous.state
            : loadServerState(store, server);
        const next = change(base);
        if (server !== null) {
          saveServerState(store, server, next);
        }
        return { server, state: next };
      });
    },
    [server, store]
  );

  return [current, update];
};
