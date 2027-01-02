import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { encodeStartup } from "../../tests/sample-startup.ts";
import { WrappedResponse } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { InventoryUpdateDTO } from "./generated/ts/inventory.ts";
import { SubscriptionsDTO } from "./generated/ts/shop.ts";
import { readResourceEvents } from "./resource-events.ts";

const respond = (messages: Any[]): string =>
  base64encode(
    WrappedResponse.toBinary(
      WrappedResponse.create({ root_context: { messages } })
    )
  );

describe("readResourceEvents", () => {
  test("reads amounts, limits and timers at startup", async () => {
    const { readings, wonders } = readResourceEvents(
      await encodeStartup(["InventoryDTO", "ReworkedWondersDTO"])
    );
    const byId = new Map(readings.map((reading) => [reading.id, reading]));

    // 150 of 100 and the 50 more from rewards.
    expect(byId.get("campaign_energy")).toEqual({
      amount: 150,
      extraLimit: 50,
      id: "campaign_energy",
      isFull: true,
      refillAt: Date.parse("2026-12-18T17:08:22.962Z"),
    });
    expect(byId.get("treasure_hunt_attempt")).toEqual({
      amount: 8,
      extraLimit: 0,
      id: "treasure_hunt_attempt",
      isFull: false,
      refillAt: Date.parse("2026-12-18T16:30:28.380Z"),
    });
    expect(byId.get("wonder_help_actions")?.refillAt).toBe(
      Date.parse("2026-12-19T00:00:00Z")
    );
    expect(byId.get("coins")?.extraLimit).toBe(4_225_000);
    expect(wonders).toEqual({ Arabia_Petra: 3 });
  });

  test("reads what a call changed, which comes without a timer", () => {
    const update = InventoryUpdateDTO.create({
      entries: [
        { amount: 0n, definition_id: "resource.pvp_energy" },
        { amount: 2n, definition_id: "item.chest" },
      ],
    });
    expect(
      readResourceEvents(respond([Any.pack(update, InventoryUpdateDTO)]))
    ).toEqual({
      benefits: null,
      readings: [{ amount: 0, id: "pvp_energy" }],
      wonders: {},
    });
  });

  test("lists the benefits of subscriptions that count", () => {
    const subscriptions = SubscriptionsDTO.create({
      subscriptions: [
        {
          is_entitled: true,
          subscription_benefit_definition_ids: [
            "subscription_benefit.STORAGE_CAPACITY",
          ],
        },
        {
          is_entitled: false,
          subscription_benefit_definition_ids: ["subscription_benefit.OTHER"],
        },
      ],
    });
    expect(
      readResourceEvents(respond([Any.pack(subscriptions, SubscriptionsDTO)]))
        .benefits
    ).toEqual(["STORAGE_CAPACITY"]);
  });

  test("answers nothing for what isn't a game response", () => {
    expect(readResourceEvents("%%%").readings).toEqual([]);
  });
});
