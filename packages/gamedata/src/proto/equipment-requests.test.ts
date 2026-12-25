import { describe, expect, test } from "bun:test";

import { base64encode } from "@protobuf-ts/runtime";

import {
  encodeEquip,
  encodeSell,
  encodeToggleLock,
  encodeUnequip,
  readFailure,
} from "./equipment-requests.ts";
import { VoidResponse, WrappedResponse } from "./generated/ts/communication.ts";
import { SoftErrorType } from "./generated/ts/gamedesign_enums.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";

const encode = (value: WrappedResponse): string =>
  base64encode(WrappedResponse.toBinary(value));

// Bodies recorded from the game (1.60.4).
describe("requests are the game's, byte for byte", () => {
  test("sell", () => {
    expect(encodeSell(["397262551", "389820062", "404828234"])).toEqual({
      body: "Cg/X/ba9AZ7d8LkByuCEwQE=",
      pathname: "/game/equipment/sell",
    });
  });

  test("equip", () => {
    expect(encodeEquip("232321573", "MontezumaI")).toEqual({
      body: "CKXk424SD2hlcm8uTW9udGV6dW1hSQ==",
      pathname: "/game/equipment/equip",
    });
  });

  test("unequip", () => {
    expect(encodeUnequip("239100328")).toEqual({
      body: "CKjDgXI=",
      pathname: "/game/equipment/unequip",
    });
  });

  test("lock and unlock", () => {
    expect(encodeToggleLock("287267487", true)).toEqual({
      body: "CAEYn7X9iAEgAQ==",
      pathname: "/game/pin/toggle",
    });
    expect(encodeToggleLock("287267487", false).body).toBe("CAEYn7X9iAE=");
  });
});

describe("readFailure", () => {
  test("a normal answer is no failure", () => {
    const response = Any.pack(VoidResponse.create(), VoidResponse);
    expect(
      readFailure(encode(WrappedResponse.create({ response })))
    ).toBeNull();
  });

  test("prefers the message meant for players", () => {
    const both = { client_message: "Inventory full", error_message: "E42" };
    expect(readFailure(encode(WrappedResponse.create(both)))).toBe(
      "Inventory full"
    );
    expect(
      readFailure(
        encode(
          WrappedResponse.create({
            error_type: SoftErrorType.SoftErrorType_ALLIANCE_CLOSED,
          })
        )
      )
    ).toBe("The game refused this action.");
    expect(readFailure("not base64!")).not.toBeNull();
  });
});
