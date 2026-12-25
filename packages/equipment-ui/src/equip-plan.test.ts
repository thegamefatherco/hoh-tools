import { describe, expect, test } from "bun:test";

import type { OwnedItem } from "@hoh-tools/equipment/model";

import { planEquip, runEquip } from "./equip-plan.ts";
import type { EquipMove } from "./equip-plan.ts";

const item = (
  id: string,
  slot: string,
  heroId: string | null = null
): OwnedItem => ({
  heroId,
  id,
  level: 1,
  main: "Attack",
  rarity: 3,
  set: "Maori",
  slot,
  subs: [],
});

describe("planEquip", () => {
  test("a free piece goes straight into an empty slot", () => {
    const hat = item("hat", "Hat");
    expect(planEquip([{ heroId: "A", items: [hat] }], [hat])).toEqual({
      losers: [],
      moves: [{ heroId: "A", itemId: "hat", slot: "Hat", unequip: [] }],
    });
  });

  test("pieces already worn need nothing, and slots left out are kept", () => {
    const hat = item("hat", "Hat", "A");
    const ring = item("ring", "Ring", "A");
    expect(
      planEquip([{ heroId: "A", items: [hat] }], [hat, ring]).moves
    ).toEqual([]);
  });

  test("the slot's piece and the wanted one come off first", () => {
    const old = item("old", "Hat", "A");
    const taken = item("taken", "Hat", "Outsider");
    const plan = planEquip([{ heroId: "A", items: [taken] }], [old, taken]);
    expect(plan.moves[0]?.unequip).toEqual(["old", "taken"]);
    expect(plan.losers).toEqual(["Outsider"]);
  });

  test("teammates swap pieces without taking one off twice", () => {
    const a = item("a", "Hat", "A");
    const b = item("b", "Hat", "B");
    const plan = planEquip(
      [
        { heroId: "A", items: [b] },
        { heroId: "B", items: [a] },
      ],
      [a, b]
    );
    expect(plan).toEqual({
      losers: [],
      moves: [
        { heroId: "A", itemId: "b", slot: "Hat", unequip: ["a", "b"] },
        { heroId: "B", itemId: "a", slot: "Hat", unequip: [] },
      ],
    });
  });

  test("a chain of three ends with every hero in their piece", () => {
    const items = ["A", "B", "C"].map((hero) => item(`of${hero}`, "Hat", hero));
    const [ofA, ofB, ofC] = items as [OwnedItem, OwnedItem, OwnedItem];
    const { moves } = planEquip(
      [
        { heroId: "A", items: [ofB] },
        { heroId: "B", items: [ofC] },
        { heroId: "C", items: [ofA] },
      ],
      items
    );
    const worn = new Map(items.map(({ heroId, id }) => [id, heroId]));
    for (const move of moves) {
      for (const id of move.unequip) {
        expect(worn.get(id)).not.toBeNull();
        worn.set(id, null);
      }
      expect(worn.get(move.itemId)).toBeNull();
      expect([...worn.values()]).not.toContain(move.heroId);
      worn.set(move.itemId, move.heroId);
    }
    expect(Object.fromEntries(worn)).toEqual({ ofA: "C", ofB: "A", ofC: "B" });
  });
});

const recorder = (failOn?: string) => {
  const calls: string[] = [];
  const log = (call: string): Promise<void> => {
    calls.push(call);
    return call === failOn
      ? Promise.reject(new Error("Refused"))
      : Promise.resolve();
  };
  return {
    actions: {
      equip: (_server: string, id: string, hero: string) =>
        log(`+${id}@${hero}`),
      unequip: (_server: string, id: string) => log(`-${id}`),
    },
    calls,
  };
};

describe("runEquip", () => {
  const moves: EquipMove[] = [
    { heroId: "A", itemId: "1", slot: "Hat", unequip: ["9", "1"] },
    { heroId: "A", itemId: "2", slot: "Ring", unequip: [] },
  ];

  test("sends every call in order and reports progress", async () => {
    const { actions, calls } = recorder();
    const progress: number[] = [];
    const outcome = await runEquip(moves, {
      actions,
      onProgress: (done) => progress.push(done),
      server: "un1",
      signal: new AbortController().signal,
    });
    expect(outcome).toEqual({ done: 2, status: "done" });
    expect(calls).toEqual(["-9", "-1", "+1@A", "+2@A"]);
    expect(progress).toEqual([1, 2]);
  });

  test("ends at the first error", async () => {
    const { actions, calls } = recorder("-1");
    const outcome = await runEquip(moves, {
      actions,
      onProgress: () => {},
      server: "un1",
      signal: new AbortController().signal,
    });
    expect(outcome).toMatchObject({
      done: 0,
      failed: moves[0],
      status: "failed",
    });
    expect(calls).toEqual(["-9", "-1"]);
  });

  test("stops between moves, never inside one", async () => {
    const { actions, calls } = recorder();
    const controller = new AbortController();
    const outcome = await runEquip(moves, {
      actions: {
        ...actions,
        unequip: (server, id) => {
          controller.abort();
          return actions.unequip(server, id);
        },
      },
      onProgress: () => {},
      server: "un1",
      signal: controller.signal,
    });
    expect(outcome).toEqual({ done: 1, status: "stopped" });
    expect(calls).toEqual(["-9", "-1", "+1@A"]);
  });
});
