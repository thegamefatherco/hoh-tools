/** The game calls that put recommended builds on heroes, in an order the game accepts. */
import type { OwnedItem } from "@hoh-tools/equipment/model";

import type { GameActions } from "./game-actions.ts";

/** One slot of one hero changed: pieces in the way come off first, as in the game. */
export interface EquipMove {
  heroId: string;
  itemId: string;
  slot: string;
  /** Items to take off before: the slot's current piece and, if worn, the wanted one. */
  unequip: string[];
}

export interface EquipPlan {
  /** Heroes without a build here who lose a piece. */
  losers: string[];
  moves: EquipMove[];
}

const slotKey = (heroId: string, slot: string): string => `${heroId}:${slot}`;

/**
 * Follows the gear as each move changes it, so teammates can swap pieces. Slots a build leaves
 * empty keep what they have.
 */
export const planEquip = (
  builds: readonly { heroId: string; items: readonly OwnedItem[] }[],
  items: readonly OwnedItem[]
): EquipPlan => {
  const wearer = new Map<string, string>();
  const worn = new Map<string, string>();
  for (const item of items) {
    if (item.heroId !== null) {
      wearer.set(item.id, item.heroId);
      worn.set(slotKey(item.heroId, item.slot), item.id);
    }
  }
  const built = new Set(builds.map((build) => build.heroId));
  const losers = new Set<string>();
  const moves: EquipMove[] = [];

  for (const { heroId, items: wanted } of builds) {
    for (const { id, slot } of wanted) {
      const from = wearer.get(id);
      if (from === heroId) {
        continue;
      }
      const unequip: string[] = [];
      const key = slotKey(heroId, slot);
      const current = worn.get(key);
      if (current !== undefined) {
        unequip.push(current);
        wearer.delete(current);
      }
      if (from !== undefined) {
        unequip.push(id);
        worn.delete(slotKey(from, slot));
        if (!built.has(from)) {
          losers.add(from);
        }
      }
      worn.set(key, id);
      wearer.set(id, heroId);
      moves.push({ heroId, itemId: id, slot, unequip });
    }
  }
  return { losers: [...losers], moves };
};

export type EquipOutcome =
  | { done: number; status: "done" }
  | { done: number; status: "stopped" }
  | { done: number; error: unknown; failed: EquipMove; status: "failed" };

/**
 * Makes the moves one request at a time. Stopping takes effect between moves, so no slot is left
 * empty; an error ends the run, with at most its own move half done.
 */
export const runEquip = async (
  moves: readonly EquipMove[],
  {
    actions,
    onProgress,
    server,
    signal,
  }: {
    actions: Pick<GameActions, "equip" | "unequip">;
    onProgress: (done: number) => void;
    server: string;
    signal: AbortSignal;
  }
): Promise<EquipOutcome> => {
  let done = 0;
  for (const move of moves) {
    if (signal.aborted) {
      return { done, status: "stopped" };
    }
    try {
      // The game needs each piece off before the next one goes on.
      /* oxlint-disable no-await-in-loop */
      for (const itemId of move.unequip) {
        await actions.unequip(server, itemId);
      }
      await actions.equip(server, move.itemId, move.heroId);
      /* oxlint-enable no-await-in-loop */
    } catch (error) {
      return { done, error, failed: move, status: "failed" };
    }
    done += 1;
    onProgress(done);
  }
  return { done, status: "done" };
};
