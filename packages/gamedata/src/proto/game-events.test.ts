import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { readGameEvents } from "./game-events.ts";
import {
  BatchResponse,
  WrappedResponse,
} from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import {
  EventSeenComponentDTO,
  InGameEventDTO,
  InGameEventPush,
  InGameEventStateDTO,
} from "./generated/ts/ingame_event.ts";
import { GameDesignReference } from "./generated/ts/startup.ts";

const at = (day: string): Timestamp =>
  Timestamp.fromDate(new Date(`${day}T12:00:00Z`));

const seen = Any.pack(EventSeenComponentDTO.create(), EventSeenComponentDTO);

const shop = InGameEventDTO.create({
  definition: {
    components: [
      Any.pack(
        GameDesignReference.create({
          dto_type_url: "type.googleapis.com/HarborShopDefinitionDTO",
          id: "harbor_shop.ArenaShop",
        }),
        GameDesignReference
      ),
      seen,
      seen,
    ],
    id: "event.ArenaShop",
  },
  definition_id: "event.ArenaShop",
  end: at("2026-12-28"),
  id: 99_422n,
  start: at("2026-12-21"),
  state: InGameEventStateDTO.PREPARED,
});

const wrap = (events: InGameEventDTO[]): WrappedResponse =>
  WrappedResponse.create({
    root_context: {
      messages: [Any.pack(InGameEventPush.create({ events }), InGameEventPush)],
    },
  });

const encode = (wrapped: WrappedResponse): string =>
  base64encode(WrappedResponse.toBinary(wrapped));

describe("readGameEvents", () => {
  test("reads the dates, the state and what the event is made of", () => {
    expect(readGameEvents(encode(wrap([shop])))).toEqual([
      {
        components: ["HarborShopDefinitionDTO", "EventSeenComponentDTO"],
        definitionId: "ArenaShop",
        endsAt: Date.UTC(2026, 11, 28, 12),
        id: "99422",
        startsAt: Date.UTC(2026, 11, 21, 12),
        state: "prepared",
      },
    ]);
  });

  test("reads an event without a state as blocked, the protobuf default", () => {
    const [event] = readGameEvents(
      encode(
        wrap([
          InGameEventDTO.create({
            ...shop,
            // The default is left out of the message.
            state: InGameEventStateDTO.BLOCKED,
          }),
        ])
      )
    );
    expect(event?.state).toBe("blocked");
  });

  test("reads the definition's id when the event has none, and skips events without dates", () => {
    const events = readGameEvents(
      encode(
        wrap([
          InGameEventDTO.create({ ...shop, definition_id: "" }),
          InGameEventDTO.create({ definition_id: "event.PvP", id: 1n }),
        ])
      )
    );
    expect(events.map((event) => event.definitionId)).toEqual(["ArenaShop"]);
  });

  test("reads events inside batched responses", () => {
    const batch = WrappedResponse.create({
      response: Any.pack(
        BatchResponse.create({ responses: [{ response: wrap([shop]) }] }),
        BatchResponse
      ),
    });
    expect(readGameEvents(encode(batch)).map((event) => event.id)).toEqual([
      "99422",
    ]);
  });

  test("finds nothing in other or broken responses", () => {
    expect(readGameEvents(encode(wrap([])))).toEqual([]);
    expect(readGameEvents(encode(WrappedResponse.create()))).toEqual([]);
    expect(readGameEvents("AAAA")).toEqual([]);
  });
});
