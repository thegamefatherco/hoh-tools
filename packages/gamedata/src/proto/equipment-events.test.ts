import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { listPushTypes, readEquipmentEvents } from "./equipment-events.ts";
import {
  BatchRequest,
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
import {
  PinnedItemType,
  PinPush,
  TogglePinnedRequest,
} from "./generated/ts/pin.ts";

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

const toggle = (request: string) => ({
  pathname: "/game/pin/toggle",
  request,
});

describe("locks", () => {
  const pins = Any.pack(
    PinPush.create({
      pinned_items: [
        { item_id: 7n, type: PinnedItemType.PinnedItemType_EQUIPMENT },
        {
          definition_id: "hero.Ninja",
          type: PinnedItemType.PinnedItemType_HERO,
        },
        { item_id: 9n, type: PinnedItemType.PinnedItemType_RELIC },
      ],
    }),
    PinPush
  );
  const heroes = Any.pack(HeroPush.create(), HeroPush);
  const startup = { pathname: "/game/startup" };
  const done = encode(
    wrapped([], Any.pack(VoidResponse.create(), VoidResponse))
  );
  /** Recorded from the game: locking, then unlocking, an item. */
  const LOCK = "CAEYn7X9iAEgAQ==";
  const UNLOCK = "CAEYn7X9iAE=";

  test("startup lists the locked equipment, after the items", () => {
    const events = readEquipmentEvents(
      encode(wrapped([pins, heroes])),
      startup
    );
    expect(events.map((event) => event.kind)).toEqual(["full", "locks"]);
    expect(events[1]).toEqual({ ids: ["7"], kind: "locks" });
  });

  test("a startup without a list means nothing is locked; other lists say nothing", () => {
    const body = encode(wrapped([heroes]));
    expect(readEquipmentEvents(body, startup)).toContainEqual({
      ids: [],
      kind: "locks",
    });
    expect(
      readEquipmentEvents(body, { pathname: "/game/wakeup" })
    ).toHaveLength(1);
  });

  test("a toggle is read from its request", () => {
    expect(readEquipmentEvents(done, toggle(LOCK))).toEqual([
      { id: "287267487", kind: "lock", locked: true },
    ]);
    expect(readEquipmentEvents(done, toggle(UNLOCK))).toEqual([
      { id: "287267487", kind: "lock", locked: false },
    ]);
    expect(readEquipmentEvents(done)).toEqual([]);
  });

  test("a refused toggle changes nothing", () => {
    const refused = encode(WrappedResponse.create({ error_message: "No" }));
    expect(readEquipmentEvents(refused, toggle(LOCK))).toEqual([]);
  });

  test("batched toggles count only when their own answer succeeded", () => {
    const uuids = [1, 2].map((byte) => ({ bytes: new Uint8Array([byte]) }));
    const request = BatchRequest.create({
      requests: uuids.map((uuid, index) => ({
        request: Any.pack(
          TogglePinnedRequest.create({
            is_pinned: true,
            item_id: BigInt(index + 1),
            type: PinnedItemType.PinnedItemType_EQUIPMENT,
          }),
          TogglePinnedRequest
        ),
        url: "/game/pin/toggle",
        uuid,
      })),
    });
    const response = BatchResponse.create({
      responses: [
        { response: wrapped([]), status_code: 200, uuid: uuids[0] },
        { response: wrapped([]), status_code: 500, uuid: uuids[1] },
      ],
    });
    expect(
      readEquipmentEvents(
        encode(wrapped([], Any.pack(response, BatchResponse))),
        {
          pathname: "/game/batch",
          request: base64encode(BatchRequest.toBinary(request)),
        }
      )
    ).toEqual([{ id: "1", kind: "lock", locked: true }]);
  });
});
