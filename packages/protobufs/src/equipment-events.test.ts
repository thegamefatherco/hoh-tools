import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { listPushTypes, readEquipmentEvents } from "./equipment-events.ts";
import {
  BatchResponse,
  VoidResponse,
  WrappedResponse,
} from "./generated/ts/communication.ts";
import {
  EquipmentLevelUpResponse,
  EquipmentPush,
  EquipmentRemovedPush,
} from "./generated/ts/equipment.ts";
import type { EquipmentDTO } from "./generated/ts/equipment.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { HeroPush, HeroUpdatedPush } from "./generated/ts/hero.ts";

const item = (id: bigint, hero = ""): EquipmentDTO =>
  EquipmentPush.create({
    equipments: [
      {
        equipment_rarity_definition_id: "equipment_rarity.5",
        equipment_set_definition_id: "equipment_set.Pharaoh",
        equipment_slot_type_definition_id: "equipment_slot_type.Hat",
        equipped_on_hero_definition_id: hero,
        id,
        level: 8,
      },
    ],
  }).equipments[0] as EquipmentDTO;

const pushOf = (...items: EquipmentDTO[]): Any =>
  Any.pack(EquipmentPush.create({ equipments: items }), EquipmentPush);

const wrapped = (messages: Any[], response?: Any): WrappedResponse =>
  WrappedResponse.create({ response, root_context: { messages } });

const encode = (value: WrappedResponse): string =>
  base64encode(WrappedResponse.toBinary(value));

describe("readEquipmentEvents", () => {
  test("reads an equip answer: the item's new state", () => {
    const events = readEquipmentEvents(
      encode(
        wrapped(
          [pushOf(item(6_520_134n, "hero.Hatshepsut"))],
          Any.pack(VoidResponse.create(), VoidResponse)
        )
      )
    );
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event?.kind).toBe("items");
    if (event?.kind === "items") {
      expect(event.items[0]?.id).toBe(6_520_134n);
      expect(event.items[0]?.equipped_on_hero_definition_id).toBe(
        "hero.Hatshepsut"
      );
    }
  });

  test("keeps the order of pushes, including removals and hero updates", () => {
    const events = readEquipmentEvents(
      encode(
        wrapped([
          pushOf(item(1n)),
          Any.pack(
            EquipmentRemovedPush.create({ equipment_ids: [2n, 3n] }),
            EquipmentRemovedPush
          ),
          Any.pack(
            HeroUpdatedPush.create({
              hero: { hero_definition_id: "hero.Ninja", level: 40 },
            }),
            HeroUpdatedPush
          ),
          Any.pack(
            EquipmentLevelUpResponse.create({ success: true }),
            EquipmentLevelUpResponse
          ),
        ])
      )
    );
    expect(events.map((event) => event.kind)).toEqual([
      "items",
      "removed",
      "hero",
    ]);
    expect(events[1]).toEqual({ ids: ["2", "3"], kind: "removed" });
  });

  test("reads the wrapped responses nested in a batch", () => {
    const batch = BatchResponse.create({
      responses: [
        { response: wrapped([pushOf(item(10n))]), status_code: 200 },
        { response: wrapped([pushOf(item(11n))]), status_code: 200 },
      ],
    });
    const body = encode(wrapped([], Any.pack(batch, BatchResponse)));
    expect(readEquipmentEvents(body)).toHaveLength(2);
    expect(listPushTypes(body)).toEqual(["EquipmentPush", "EquipmentPush"]);
  });

  test("turns a response with the hero list into one full event", () => {
    const events = readEquipmentEvents(
      encode(
        wrapped([
          Any.pack(
            HeroPush.create({
              unlocked: [{ hero_definition_id: "hero.Menes", level: 10 }],
            }),
            HeroPush
          ),
          pushOf(item(1n), item(2n, "hero.Menes")),
        ])
      )
    );
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event?.kind).toBe("full");
    if (event?.kind === "full") {
      expect(event.heroes).toHaveLength(1);
      expect(event.items).toHaveLength(2);
    }
  });

  test("ignores bodies that aren't wrapped responses", () => {
    expect(readEquipmentEvents("not base64!")).toEqual([]);
    expect(listPushTypes("")).toEqual([]);
  });
});
