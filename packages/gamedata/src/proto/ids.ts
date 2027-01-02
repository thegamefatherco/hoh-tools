import type { UUID } from "./generated/ts/uuid.ts";

/** Ids as the readers write them: short, and plain text. */

const HEX_RADIX = 16;
const BYTE_HEX_LENGTH = 2;

/** "4e1cc306…": a UUID as one word; "" for none. */
export const hexOf = (uuid: UUID | undefined): string =>
  Array.from(uuid?.bytes ?? [], (byte) =>
    byte.toString(HEX_RADIX).padStart(BYTE_HEX_LENGTH, "0")
  ).join("");

/** "unit.Unit_Hatshepsut" → "Hatshepsut", "ability.Lyre_14" → "Lyre_14". */
export const shortId = (id: string): string =>
  id.slice(id.indexOf(".") + 1).replace(/^Unit_/u, "");
