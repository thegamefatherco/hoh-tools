import {
  applyBattleEvent,
  applyPastBattle,
  applyReplay,
  withPlayers,
} from "@hoh-tools/battle-log/merge";
import {
  readBattleEvents,
  readPlayers,
} from "@hoh-tools/gamedata/proto/battle-events";
import {
  findReplay,
  readReplay,
} from "@hoh-tools/gamedata/proto/battle-replay";
import type { BattleReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import { ProxyEvent } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

import { updateBattles, updatePlayers } from "./battle-store";

/** Keeps the battles the game's calls are about. Runs in the background. */

/** Null when this version can't read it: a later one may, so it is kept all the same. */
const tryRead = (recording: Uint8Array): BattleReplay | null => {
  try {
    return readReplay(recording);
  } catch (error) {
    console.error("[hoh-tools] Could not read a battle's replay", error);
    return null;
  }
};

const savePlayers = async (server: string, response: string): Promise<void> => {
  const players = readPlayers(response);
  if (players.ownId !== null || players.alliances.length > 0) {
    await updatePlayers(server, (known) => withPlayers(known, players));
  }
};

// Battles build on each other's calls: each waits for the one before it.
let pending: Promise<void> = Promise.resolve();

const save = async (
  previous: Promise<void>,
  payload: unknown
): Promise<void> => {
  const now = Date.now();
  try {
    await previous;
  } catch {
    // The previous call failed on its own; this one goes ahead.
  }
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const { event, pathname, request, response, server } = parsed.data;
  await savePlayers(server, response);
  // Startup lists no battles, and is large.
  if (event === ProxyEvent.STARTUP) {
    return;
  }
  const call = { pathname, ...(request !== undefined && { request }) };
  for (const change of readBattleEvents(response, call)) {
    if (change.kind === "past") {
      const battles = new Map(
        change.battles.map((battle) => [battle.battleId, battle])
      );
      // One change after the other, in the game's order.
      // oxlint-disable-next-line no-await-in-loop
      await updateBattles(
        server,
        [...battles.keys()],
        (record, id, players) => {
          const battle = battles.get(id);
          if (battle === undefined) {
            throw new Error(`Battle ${id} is not in the log`);
          }
          return applyPastBattle(record, battle, { now, players, server });
        }
      );
    } else {
      // oxlint-disable-next-line no-await-in-loop
      await updateBattles(server, [change.battleId], (record, _id, players) =>
        applyBattleEvent(record, change, { now, players, server })
      );
    }
  }
  const found = findReplay(response, call);
  if (found !== null) {
    // A copy: it is a view into the whole response, which would be stored with it.
    const recording = new Uint8Array(found.replay);
    const replay = tryRead(recording);
    await updateBattles(server, [found.battleId], (record, id, players) =>
      applyReplay(record, id, recording, replay, { now, players, server })
    );
  }
};

export const saveBattles = async (payload: unknown): Promise<void> => {
  const write = save(pending, payload);
  pending = write;
  await write;
};
