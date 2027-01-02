import {
  chooseServer,
  chosenServer,
  serverToShow,
  watchServerChoice,
} from "@hoh-tools/ui/lib/server-choice";
import { useSyncExternalStore } from "react";

export interface ServerChoice {
  choose: (server: string) => void;
  /** Null without data of any server. */
  server: string | null;
  servers: readonly string[];
}

const noServer = (): null => null;

/** The server to show, the same in every tool. `readAt` is when each server's data was read. */
export const useServerChoice = (
  readAt: Readonly<Record<string, number>>
): ServerChoice => {
  const choice = useSyncExternalStore(
    watchServerChoice,
    chosenServer,
    noServer
  );
  return {
    choose: chooseServer,
    server: serverToShow(choice, readAt),
    servers: Object.keys(readAt).toSorted(),
  };
};
