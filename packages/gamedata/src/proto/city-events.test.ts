import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";
import type { IMessageType, PartialMessage } from "@protobuf-ts/runtime";

import { readCityEvents } from "./city-events.ts";
import type { CityEvent } from "./city-events.ts";
import {
  BuildingDTO,
  BuildingRotationType,
  MultiMoveBuildingRequest,
  SellBuildingRequest,
  StartConstructionResponse,
} from "./generated/ts/building.ts";
import { CityDeletedPush, CityDTO, GridAreaDTO } from "./generated/ts/city.ts";
import {
  BatchRequest,
  BatchResponse,
  WrappedResponse,
} from "./generated/ts/communication.ts";
import type { SoftErrorType } from "./generated/ts/gamedesign_enums.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import { PlayerDTO } from "./generated/ts/player.ts";
import { ProductionType } from "./generated/ts/production_type.ts";
import { OtherCityDTO } from "./generated/ts/visit_city.ts";

const STARTUP = "/game/startup";
const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 18, 10);
const END = START + HOUR;

const at = (ms: number): Timestamp => Timestamp.fromDate(new Date(ms));
const uuid = (value: number) => ({ bytes: new Uint8Array(16).fill(value) });
const idOf = (value: number) => ({ id: uuid(value) });
const keyOf = (value: number): string => base64encode(uuid(value).bytes);

const bytes = <T extends object>(type: IMessageType<T>, message: T): string =>
  base64encode(type.toBinary(message));

const encode = (messages: Any[], response?: Any): string =>
  bytes(
    WrappedResponse,
    WrappedResponse.create({ response, root_context: { messages } })
  );

const HOME = "FeudalAge_Home_Average_3";

const home = BuildingDTO.create({
  city_id: 7n,
  definition_id: `building.Building_${HOME}`,
  id: idOf(1),
  rotation: BuildingRotationType.BuildingRotationType_ROTATION_90,
  x: 30,
  y: 41,
});
const HOME_BUILDING = { id: HOME, key: keyOf(1), rot: 1, x: 30, y: 41 };

const capital = CityDTO.create({
  buildings: [
    home,
    { definition_id: "building.Building_Capital_CityHall_1", x: 26, y: 47 },
  ],
  definition_id: "city.City_Capital",
  grid: [
    { expansion_definition_id: "expansion.Expansion_Capital_1", x: 31, y: 35 },
    {
      construction: { complete_at: at(END) },
      expansion_definition_id: "expansion.Expansion_Capital_2",
      x: 35,
      y: 35,
    },
    { x: 0, y: 0 },
  ],
  id: 7n,
});

const timersOf = (building: Partial<BuildingDTO>) => {
  const [event] = readCityEvents(
    encode([
      Any.pack(BuildingDTO.create({ ...home, ...building }), BuildingDTO),
    ]),
    { pathname: "/game/building/finish-upgrades" }
  );
  return event?.kind === "building" ? event.timers : null;
};

const productionTimersOf = (
  productions: PartialMessage<BuildingDTO>["productions"]
) => timersOf(BuildingDTO.create({ ...home, productions }));

const endsOf = (productions: PartialMessage<BuildingDTO>["productions"]) =>
  productionTimersOf(productions)?.map(({ endsAt }) => endsAt);

const kinds = (events: CityEvent[]): string[] =>
  events.map((event) => event.kind);

describe("full cities", () => {
  test("reads the loaded cities with stripped ids", () => {
    const events = readCityEvents(
      encode([
        Any.pack(PlayerDTO.create(), PlayerDTO),
        Any.pack(capital, CityDTO),
      ]),
      { pathname: STARTUP }
    );
    expect(events).toEqual([
      {
        city: {
          buildings: [
            HOME_BUILDING,
            { id: "Capital_CityHall_1", key: "", rot: 0, x: 26, y: 47 },
          ],
          cityId: "Capital",
          // Not the one still being unlocked, nor the area without an expansion.
          expansions: ["Capital_1"],
          gameId: "7",
        },
        kind: "city",
        timers: [{ endsAt: END, id: "expansion:Capital_2", kind: "expansion" }],
      },
    ]);
  });

  test("ignores other players' cities, broken bodies and errors", () => {
    const visited = Any.pack(
      OtherCityDTO.create({ buildings: [home], id: 9n }),
      OtherCityDTO
    );
    const call = { pathname: "/game/visit-city" };
    expect(readCityEvents(encode([], visited), call)).toEqual([]);
    expect(readCityEvents("%%%", call)).toEqual([]);
    const error = WrappedResponse.create({ error_message: "maintenance" });
    expect(readCityEvents(bytes(WrappedResponse, error), call)).toEqual([]);
  });
});

describe("single changes", () => {
  test("reads a building from an answer, a start and a push", () => {
    const expected = {
      building: HOME_BUILDING,
      gameId: "7",
      kind: "building" as const,
      timers: [],
    };
    const packed = Any.pack(home, BuildingDTO);
    const started = Any.pack(
      StartConstructionResponse.create({ building: home }),
      StartConstructionResponse
    );
    const call = { pathname: "/game/building/finish-upgrade" };
    expect(readCityEvents(encode([], packed), call)).toEqual([expected]);
    expect(readCityEvents(encode([], started), call)).toEqual([expected]);
    expect(readCityEvents(encode([packed]), call)).toEqual([expected]);
  });

  test("reads moves and sales from their requests", () => {
    const move = MultiMoveBuildingRequest.create({
      move_requests: [{ building_id: idOf(1), rotation: 1, x: 3, y: 4 }],
    });
    expect(
      readCityEvents(encode([]), {
        pathname: "/game/building/multi-move",
        request: bytes(MultiMoveBuildingRequest, move),
      })
    ).toEqual([
      { kind: "moved", spots: [{ key: keyOf(1), rot: 1, x: 3, y: 4 }] },
    ]);

    const sell = SellBuildingRequest.create({ building_id: idOf(2) });
    const call = {
      pathname: "/game/building/sell",
      request: bytes(SellBuildingRequest, sell),
    };
    expect(readCityEvents(encode([]), call)).toEqual([
      { key: keyOf(2), kind: "sold" },
    ]);
    const refused = WrappedResponse.create({ error_message: "no" });
    expect(readCityEvents(bytes(WrappedResponse, refused), call)).toEqual([]);
  });

  test("a part-paid expansion is not unlocked", () => {
    const area = GridAreaDTO.create({
      city_id: 7n,
      expansion_definition_id: "expansion.Expansion_Capital_3",
    });
    const paid = encode([], Any.pack(area, GridAreaDTO));
    expect(
      readCityEvents(paid, { pathname: "/game/city/partial-pay-area" })
    ).toEqual([]);
    expect(
      readCityEvents(paid, { pathname: "/game/city/finish-unlock-area" })
    ).toEqual([
      {
        gameId: "7",
        id: "Capital_3",
        kind: "expansion",
        timers: [],
        unlocked: true,
      },
    ]);
    const building = GridAreaDTO.create({
      ...area,
      construction: { complete_at: at(END) },
    });
    const [event] = readCityEvents(
      encode([], Any.pack(building, GridAreaDTO)),
      { pathname: "/game/city/partial-pay-area" }
    );
    expect(event).toMatchObject({ timers: [{ endsAt: END }], unlocked: false });
  });

  test("reads a deleted city", () => {
    const push = CityDeletedPush.create({ city_id: 8n });
    expect(
      readCityEvents(encode([Any.pack(push, CityDeletedPush)]), {
        pathname: "/game/event/get",
      })
    ).toEqual([{ gameId: "8", kind: "deleted" }]);
  });
});

describe("batches", () => {
  test("follows the calls in order and skips the refused ones", () => {
    const sale = (value: number) => ({
      request: Any.pack(
        SellBuildingRequest.create({ building_id: idOf(value) }),
        SellBuildingRequest
      ),
      url: "/game/building/sell",
      uuid: uuid(value),
    });
    const request = BatchRequest.create({
      requests: [
        { url: "/game/building/finish-upgrade", uuid: uuid(9) },
        sale(1),
        sale(2),
        sale(3),
      ],
    });
    const response = BatchResponse.create({
      responses: [
        {
          response: { response: Any.pack(home, BuildingDTO) },
          status_code: 200,
          uuid: uuid(9),
        },
        { response: {}, status_code: 200, uuid: uuid(1) },
        { response: {}, status_code: 500, uuid: uuid(2) },
        {
          response: { error_type: 1 as SoftErrorType },
          status_code: 200,
          uuid: uuid(3),
        },
      ],
    });
    const events = readCityEvents(
      encode([Any.pack(capital, CityDTO)], Any.pack(response, BatchResponse)),
      { pathname: "/game/batch", request: bytes(BatchRequest, request) }
    );
    expect(kinds(events)).toEqual(["building", "sold", "city"]);
    expect(events[1]).toEqual({ key: keyOf(1), kind: "sold" });
  });
});

describe("timers", () => {
  test("constructions and upgrades until they are completed", () => {
    const expected = {
      buildingId: HOME,
      buildingKey: keyOf(1),
      endsAt: END,
      id: `building:${keyOf(1)}`,
      kind: "building" as const,
      startsAt: START,
    };
    const work = {
      complete_at: at(END),
      completed: false,
      definition_id: "",
      id: 1n,
      started: true,
      started_at: at(START),
    };
    expect(timersOf({ construction: work })).toEqual([
      { ...expected, work: "construction" },
    ]);
    expect(timersOf({ upgrade: work })).toEqual([
      { ...expected, work: "upgrade" },
    ]);
    expect(timersOf({ upgrade: { ...work, completed: true } })).toEqual([]);
  });

  const running = {
    duration: 3600,
    is_started: true,
    started_at: at(START),
  };
  const waiting = { duration: 3600 };
  const done = { ...running, is_complete: true, started_at: at(START - HOUR) };
  const worker = { production_type: ProductionType.ProductionType_WORKER };

  test("a production queue ends with its last item", () => {
    const capes = { definition_id: "production.Production10_Building_X" };
    const wool = { definition_id: "production.Production1_Building_X" };
    expect(
      productionTimersOf([
        { ...running, ...worker, ...capes },
        { ...waiting, ...worker, ...capes, slot: 1 },
        { ...waiting, ...worker, ...wool, duration: 7200, slot: 2 },
      ])
    ).toEqual([
      {
        buildingId: HOME,
        buildingKey: keyOf(1),
        endsAt: END + 3 * HOUR,
        id: `production:${keyOf(1)}:${ProductionType.ProductionType_WORKER}`,
        kind: "production",
        products: ["Production10_Building_X", "Production1_Building_X"],
        startsAt: START,
      },
    ]);
    // Finished items stay in the queue until they are collected.
    expect(endsOf([done, running, waiting])).toEqual([END + HOUR]);
    expect(endsOf([done])).toEqual([]);
  });

  test("a farm ends when it is full", () => {
    expect(endsOf([{ ...running, duration: 21_600 }])).toEqual([
      START + 6 * HOUR,
    ]);
  });

  test("goods made at once end with the last one", () => {
    expect(endsOf([running, { ...running, duration: 7200 }])).toEqual([
      END + HOUR,
    ]);
  });

  test("what a building makes by itself doesn't wait for its workers", () => {
    expect(
      endsOf([
        { ...running, duration: 14_400 },
        { ...running, ...worker },
        { ...waiting, ...worker },
      ])
    ).toEqual([START + 4 * HOUR, END + HOUR]);
  });

  test("a queue that isn't running has no end", () => {
    expect(endsOf([waiting, waiting])).toEqual([]);
  });
});
