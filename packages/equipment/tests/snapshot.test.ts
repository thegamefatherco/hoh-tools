import { describe, expect, test } from "bun:test";

import { readEquipmentEvents } from "@hoh-tools/gamedata/proto/equipment-events";

import captureJson from "../fixtures/equipment-actions.json" with { type: "json" };
import type { EquipmentDtoLike } from "../src/model.ts";
import { applyEquipmentEvents } from "../src/snapshot.ts";
import type { EquipmentSnapshot } from "../src/snapshot.ts";

const CAPTURE = captureJson as {
  calls: { pathname: string; response: string }[];
};

const dto = (id: string, hero = "", level = 4): EquipmentDtoLike => ({
  equipment_rarity_definition_id: "equipment_rarity.3",
  equipment_set_definition_id: "equipment_set.Monk",
  equipment_slot_type_definition_id: "equipment_slot_type.Garment",
  equipped_on_hero_definition_id: hero,
  id,
  level,
  main_attribute: {
    unit_stat_attribute_definition_id: "stat_attribute.Defense",
  },
});

const start = (): EquipmentSnapshot => {
  const snapshot = applyEquipmentEvents(
    undefined,
    [
      {
        heroes: [{ hero_definition_id: "hero.Hatshepsut", level: 30 }],
        items: [dto("1"), dto("2", "hero.Hatshepsut")],
        kind: "full",
      },
    ],
    100
  );
  if (snapshot === undefined) {
    throw new Error("A full list starts a snapshot");
  }
  return snapshot;
};

describe("applyEquipmentEvents", () => {
  test("a full list starts a snapshot; partial updates alone don't", () => {
    expect(start().capturedAt).toBe(100);
    expect(Object.keys(start().items)).toEqual(["1", "2"]);
    expect(
      applyEquipmentEvents(undefined, [{ items: [dto("1")], kind: "items" }], 1)
    ).toBeUndefined();
  });

  test("upserts items and keeps the object when nothing changed", () => {
    const snapshot = start();
    expect(
      applyEquipmentEvents(
        snapshot,
        [{ items: [dto("1")], kind: "items" }],
        200
      )
    ).toBe(snapshot);
    const moved = applyEquipmentEvents(
      snapshot,
      [{ items: [dto("1", "hero.Menes"), dto("3")], kind: "items" }],
      200
    );
    expect(moved?.items["1"]?.heroId).toBe("Menes");
    expect(moved?.items["3"]).toBeDefined();
    expect(moved?.updatedAt).toBe(200);
    expect(moved?.capturedAt).toBe(100);
  });

  test("removes sold items and updates heroes", () => {
    const next = applyEquipmentEvents(
      start(),
      [
        { ids: ["2", "404"], kind: "removed" },
        {
          hero: { hero_definition_id: "hero.Hatshepsut", level: 31 },
          kind: "hero",
        },
      ],
      300
    );
    expect(Object.keys(next?.items ?? {})).toEqual(["1"]);
    expect(next?.heroes["Hatshepsut"]?.level).toBe(31);
  });

  test("a later full list replaces everything", () => {
    const next = applyEquipmentEvents(
      start(),
      [{ heroes: [], items: [dto("9")], kind: "full" }],
      400
    );
    expect(Object.keys(next?.items ?? {})).toEqual(["9"]);
    expect(next?.capturedAt).toBe(400);
  });
});

const lock = (id: string, locked: boolean) =>
  ({ id, kind: "lock", locked }) as const;

describe("locks", () => {
  test("stay unknown until the game lists them", () => {
    const snapshot = start();
    expect(snapshot.locked).toBeUndefined();
    expect(applyEquipmentEvents(snapshot, [lock("1", true)], 200)).toBe(
      snapshot
    );
  });

  test("follow the list and every toggle after it", () => {
    const listed = applyEquipmentEvents(
      start(),
      [{ ids: ["2"], kind: "locks" }],
      200
    );
    expect(listed?.locked).toEqual(["2"]);
    const both = applyEquipmentEvents(listed, [lock("1", true)], 300);
    expect(both?.locked).toEqual(["1", "2"]);
    expect(applyEquipmentEvents(both, [lock("1", true)], 400)).toBe(both);
    expect(applyEquipmentEvents(both, [lock("2", false)], 400)?.locked).toEqual(
      ["1"]
    );
  });

  test("survive a full list that doesn't mention them", () => {
    const listed = applyEquipmentEvents(
      start(),
      [
        { ids: ["2"], kind: "locks" },
        { heroes: [], items: [dto("2")], kind: "full" },
      ],
      200
    );
    expect(listed?.locked).toEqual(["2"]);
  });
});

describe("replaying a recorded session", () => {
  test("ends with the game's state after every action", () => {
    // Seeded with the item that gets sold, so its removal shows.
    let snapshot = applyEquipmentEvents(
      undefined,
      [{ heroes: [], items: [dto("5979731")], kind: "full" }],
      0
    );
    for (const [index, call] of CAPTURE.calls.entries()) {
      snapshot = applyEquipmentEvents(
        snapshot,
        readEquipmentEvents(call.response),
        index + 1
      );
    }
    const items = snapshot?.items ?? {};
    const heroOf = (id: string): string | null | undefined => items[id]?.heroId;

    // apply-loadout put Hatshepsut back to two pieces and moved 4589159 to Lestrade.
    expect(heroOf("5079827")).toBe("Hatshepsut");
    expect(heroOf("5855613")).toBe("Hatshepsut");
    expect(heroOf("4589159")).toBe("InspectorLestrade");
    // Pieces Lestrade's loadout replaced, and the batch unequips.
    expect(heroOf("6597168")).toBeNull();
    expect(heroOf("4333108")).toBeNull();
    expect(heroOf("6520134")).toBe("Hatshepsut");
    // Four successful level-ups from 1, then a failure that changed nothing.
    expect(items["7818230"]?.level).toBe(5);
    expect(
      items["7818230"]?.subs.find((sub) => sub.unlockAt === 4)?.unlocked
    ).toBe(true);
    expect(items["5979731"]).toBeUndefined();
  });
});
