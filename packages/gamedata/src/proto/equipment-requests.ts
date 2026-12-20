import { base64encode } from "@protobuf-ts/runtime";

import { isRefused, readWrapped, TOGGLE_PIN_PATH } from "./equipment-events.ts";
import {
  EquipmentEquipRequest,
  EquipmentSellRequest,
  EquipmentUnequipRequest,
} from "./generated/ts/equipment.ts";
import { PinnedItemType, TogglePinnedRequest } from "./generated/ts/pin.ts";

/** The equipment calls the extension can send, encoded as the game encodes them. */

export interface EncodedRequest {
  /** The request body, base64. */
  body: string;
  pathname:
    | "/game/equipment/equip"
    | "/game/equipment/sell"
    | "/game/equipment/unequip"
    | typeof TOGGLE_PIN_PATH;
}

const HERO_PREFIX = "hero.";

/** Item ids are int64 decimal strings. */
export const encodeSell = (itemIds: readonly string[]): EncodedRequest => ({
  body: base64encode(
    EquipmentSellRequest.toBinary(
      EquipmentSellRequest.create({ equipment_ids: itemIds.map(BigInt) })
    )
  ),
  pathname: "/game/equipment/sell",
});

/** `heroId` is the id without its prefix: "MontezumaI". */
export const encodeEquip = (
  itemId: string,
  heroId: string
): EncodedRequest => ({
  body: base64encode(
    EquipmentEquipRequest.toBinary(
      EquipmentEquipRequest.create({
        equipment_id: BigInt(itemId),
        hero_definition_id: `${HERO_PREFIX}${heroId}`,
      })
    )
  ),
  pathname: "/game/equipment/equip",
});

export const encodeUnequip = (itemId: string): EncodedRequest => ({
  body: base64encode(
    EquipmentUnequipRequest.toBinary(
      EquipmentUnequipRequest.create({ equipment_id: BigInt(itemId) })
    )
  ),
  pathname: "/game/equipment/unequip",
});

export const encodeToggleLock = (
  itemId: string,
  locked: boolean
): EncodedRequest => ({
  body: base64encode(
    TogglePinnedRequest.toBinary(
      TogglePinnedRequest.create({
        is_pinned: locked,
        item_id: BigInt(itemId),
        type: PinnedItemType.PinnedItemType_EQUIPMENT,
      })
    )
  ),
  pathname: TOGGLE_PIN_PATH,
});

/** The error a response (base64) reports, in the game's words if it has any, or null. */
export const readFailure = (base64: string): string | null => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return "The game's answer could not be read.";
  }
  if (!isRefused(wrapped)) {
    return null;
  }
  return (
    wrapped.client_message ||
    wrapped.error_message ||
    "The game refused this action."
  );
};
