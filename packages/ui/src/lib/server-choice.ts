/**
 * The game server the player picked, for every tool. It is forgotten when the page closes, so that
 * the tools open on the server that was played last.
 */
let chosen: string | null = null;
const listeners = new Set<() => void>();

export const chosenServer = (): string | null => chosen;

export const chooseServer = (server: string): void => {
  chosen = server;
  for (const listener of listeners) {
    listener();
  }
};

export const watchServerChoice = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The picked server where there is data of it, else the one that was read last. */
export const serverToShow = (
  choice: string | null,
  readAt: Readonly<Record<string, number>>
): string | null => {
  if (choice !== null && Object.hasOwn(readAt, choice)) {
    return choice;
  }
  const [latest] = Object.entries(readAt).toSorted(
    ([, left], [, right]) => right - left
  );
  return latest?.[0] ?? null;
};
