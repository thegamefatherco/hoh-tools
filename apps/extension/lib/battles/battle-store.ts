import { NO_PLAYERS } from "@hoh-tools/battle-log/merge";
import type { Players } from "@hoh-tools/battle-log/merge";
import type {
  BattleDetails,
  BattleRecord,
  BattleSummary,
} from "@hoh-tools/battle-log/record";

import { pruneBattles } from "./prune";
import type { StoredSummary } from "./prune";

/**
 * The battle log in IndexedDB, as recordings are too large to rewrite with every change. What the
 * list shows is apart from the rest, which is only read for the battle that is opened.
 */

const DATABASE = "hoh-tools-battles";
const VERSION = 1;
const SUMMARIES = "summaries";
const DETAILS = "details";
const PLAYERS = "players";
/** Tells the extension's pages that the log has changed. */
const CHANNEL = "hoh-tools:battles";

const done = <T>(request: IDBRequest<T>): Promise<T> => {
  const { promise, reject, resolve } = Promise.withResolvers<T>();
  request.addEventListener("success", () => {
    resolve(request.result);
  });
  request.addEventListener("error", () => {
    reject(request.error ?? new Error("A request to the battle log failed"));
  });
  return promise;
};

const finished = async (transaction: IDBTransaction): Promise<void> => {
  const { promise, reject, resolve } = Promise.withResolvers<null>();
  const fail = (): void => {
    reject(transaction.error ?? new Error("The battle log was not saved"));
  };
  transaction.addEventListener("complete", () => {
    resolve(null);
  });
  transaction.addEventListener("abort", fail);
  transaction.addEventListener("error", fail);
  await promise;
};

let opened: Promise<IDBDatabase> | null = null;

const openDatabase = async (): Promise<IDBDatabase> => {
  const request = indexedDB.open(DATABASE, VERSION);
  request.addEventListener("upgradeneeded", () => {
    request.result.createObjectStore(SUMMARIES, { keyPath: "id" });
    request.result.createObjectStore(DETAILS, { keyPath: "id" });
    // By server.
    request.result.createObjectStore(PLAYERS);
  });
  const database = await done(request);
  const forget = (): void => {
    opened = null;
  };
  database.addEventListener("close", forget);
  database.addEventListener("versionchange", () => {
    database.close();
    forget();
  });
  return database;
};

const connect = async (): Promise<IDBDatabase> => {
  opened ??= openDatabase();
  try {
    return await opened;
  } catch (error) {
    opened = null;
    throw error;
  }
};

const announce = (): void => {
  const channel = new BroadcastChannel(CHANNEL);
  // A channel only reaches the extension's own pages.
  // oxlint-disable-next-line require-post-message-target-origin
  channel.postMessage(null);
  channel.close();
};

/** Calls back after each change, from any page. Returns how to stop it. */
export const watchBattles = (onChange: () => void): (() => void) => {
  const channel = new BroadcastChannel(CHANNEL);
  channel.addEventListener("message", onChange);
  return () => {
    channel.close();
  };
};

/** About what a battle takes up, in bytes. */
const sizeOf = ({ replay, ...details }: BattleDetails): number =>
  (replay?.byteLength ?? 0) + JSON.stringify(details).length;

const withoutSize = ({
  size: _size,
  ...summary
}: StoredSummary): BattleSummary => summary;

/** Deletes what is over the limits, the oldest first. */
const prune = async (transaction: IDBTransaction): Promise<void> => {
  const summaries = transaction.objectStore(SUMMARIES);
  const details = transaction.objectStore(DETAILS);
  const stored = (await done(summaries.getAll())) as StoredSummary[];
  const { emptied, removed } = pruneBattles(stored);
  for (const { id } of [...emptied, ...removed]) {
    details.delete(id);
  }
  for (const summary of emptied) {
    summaries.put({ ...summary, detail: "none", size: 0 });
  }
  for (const { id } of removed) {
    summaries.delete(id);
  }
};

/**
 * Changes some battles of a server in one go: nothing else is written in between, so calls that
 * arrive together can't undo each other.
 */
export const updateBattles = async (
  server: string,
  ids: readonly string[],
  update: (
    record: BattleRecord | undefined,
    id: string,
    players: Players
  ) => BattleRecord
): Promise<void> => {
  const database = await connect();
  const transaction = database.transaction(
    [SUMMARIES, DETAILS, PLAYERS],
    "readwrite"
  );
  const end = finished(transaction);
  const summaries = transaction.objectStore(SUMMARIES);
  const details = transaction.objectStore(DETAILS);
  const players = ((await done(transaction.objectStore(PLAYERS).get(server))) ??
    NO_PLAYERS) as Players;
  let hasChanged = false;
  await Promise.all(
    ids.map(async (id) => {
      const [summary, known] = (await Promise.all([
        done(summaries.get(id)),
        done(details.get(id)),
      ])) as [StoredSummary | undefined, BattleDetails | undefined];
      const record =
        summary === undefined
          ? undefined
          : {
              details: known ?? {
                id,
                inputs: [],
                own: [],
                totals: null,
                waves: [],
              },
              summary: withoutSize(summary),
            };
      const next = update(record, id, players);
      const isSame =
        next.details === record?.details &&
        JSON.stringify(next.summary) === JSON.stringify(record.summary);
      if (!isSame) {
        hasChanged = true;
        summaries.put({ ...next.summary, size: sizeOf(next.details) });
        details.put(next.details);
      }
    })
  );
  if (hasChanged) {
    await prune(transaction);
  }
  await end;
  if (hasChanged) {
    announce();
  }
};

/** Changes who is known on a server. */
export const updatePlayers = async (
  server: string,
  update: (players: Players) => Players
): Promise<void> => {
  const database = await connect();
  const transaction = database.transaction(PLAYERS, "readwrite");
  const end = finished(transaction);
  const store = transaction.objectStore(PLAYERS);
  const players = ((await done(store.get(server))) ?? NO_PLAYERS) as Players;
  store.put(update(players), server);
  await end;
};

export const listBattles = async (): Promise<BattleSummary[]> => {
  const database = await connect();
  const stored = (await done(
    database.transaction(SUMMARIES).objectStore(SUMMARIES).getAll()
  )) as StoredSummary[];
  return stored.map(withoutSize);
};

export const loadDetails = async (
  id: string
): Promise<BattleDetails | null> => {
  const database = await connect();
  const details = (await done(
    database.transaction(DETAILS).objectStore(DETAILS).get(id)
  )) as BattleDetails | undefined;
  return details ?? null;
};

/** A pinned battle stays when the log gets too large. */
export const pinBattle = async (
  id: string,
  isPinned: boolean
): Promise<void> => {
  const database = await connect();
  const transaction = database.transaction(SUMMARIES, "readwrite");
  const end = finished(transaction);
  const store = transaction.objectStore(SUMMARIES);
  const summary = (await done(store.get(id))) as StoredSummary | undefined;
  if (summary !== undefined) {
    store.put({ ...summary, isPinned });
  }
  await end;
  announce();
};

export const deleteBattles = async (ids: readonly string[]): Promise<void> => {
  const database = await connect();
  const transaction = database.transaction([SUMMARIES, DETAILS], "readwrite");
  const end = finished(transaction);
  for (const id of ids) {
    transaction.objectStore(SUMMARIES).delete(id);
    transaction.objectStore(DETAILS).delete(id);
  }
  await end;
  announce();
};
