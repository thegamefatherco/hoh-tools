/** Names of what fights and how, extracted by scripts/extract/battle-text.ts. */
import namesJson from "./data.json" with { type: "json" };

const NAMES: {
  abilities: Readonly<Record<string, string>>;
  units: Readonly<Record<string, string>>;
} = namesJson;

/** By ability id without its level ("Hatshepsut", "Lyre"). */
export const ABILITY_NAMES = NAMES.abilities;
/** By unit id ("IberianEra_Player_Jinete"); heroes have theirs in the equipment data. */
export const UNIT_NAMES = NAMES.units;
