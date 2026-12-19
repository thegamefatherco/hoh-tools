import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import { BuildingRotationType } from "./generated/ts/building.ts";
import { CityDTO } from "./generated/ts/city.ts";
import { WrappedResponse } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { PlayerDTO } from "./generated/ts/player.ts";
import { readStartupCities, unwrapResponse } from "./startup.ts";

const capital = CityDTO.create({
  buildings: [
    {
      definition_id: "building.Building_FeudalAge_Home_Average_3",
      rotation: BuildingRotationType.BuildingRotationType_ROTATION_90,
      x: 30,
      y: 41,
    },
    { definition_id: "building.Building_Capital_CityHall_1", x: 26, y: 47 },
  ],
  definition_id: "city.City_Capital",
  grid: [
    { expansion_definition_id: "expansion.Expansion_Capital_1", x: 31, y: 35 },
    {
      construction: {},
      expansion_definition_id: "expansion.Expansion_Capital_2",
      x: 35,
      y: 35,
    },
    { x: 0, y: 0 },
  ],
});

const startupBase64 = (): string =>
  base64encode(
    WrappedResponse.toBinary(
      WrappedResponse.create({
        root_context: {
          messages: [
            Any.pack(PlayerDTO.create(), PlayerDTO),
            Any.pack(capital, CityDTO),
          ],
        },
      })
    )
  );

describe("readStartupCities", () => {
  test("reads the loaded cities with stripped ids", () => {
    const [city, ...rest] = readStartupCities(startupBase64());
    expect(rest).toHaveLength(0);
    expect(city?.cityId).toBe("Capital");
    expect(city?.buildings).toEqual([
      { id: "FeudalAge_Home_Average_3", rot: 1, x: 30, y: 41 },
      { id: "Capital_CityHall_1", rot: 0, x: 26, y: 47 },
    ]);
  });

  test("leaves out expansions still being unlocked and areas without an expansion", () => {
    const [city] = readStartupCities(startupBase64());
    expect(city?.expansions).toEqual(["Capital_1"]);
  });

  test("rejects error responses", () => {
    const error = WrappedResponse.toBinary(
      WrappedResponse.create({ error_message: "maintenance" })
    );
    expect(() => unwrapResponse(error)).toThrow("maintenance");
  });
});
