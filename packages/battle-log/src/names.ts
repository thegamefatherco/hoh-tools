import { heroById, heroName, splitCamel } from "@hoh-tools/equipment/data";
import { ABILITY_NAMES, UNIT_NAMES } from "@hoh-tools/gamedata/battle-text";

/** Names for the ids in a battle. */

/** "_25", or "_1_1" for what has a level within a level. */
const LEVELS = /(?:_\d+)+$/u;

/** "Hatshepsut" → "Hatshepsut", "IberianEra_Player_Jinete" → "Jinete". */
export const unitName = (unitId: string): string =>
  heroById(unitId) === undefined
    ? (UNIT_NAMES[unitId] ?? splitCamel(unitId.replaceAll("_", " ")))
    : heroName(unitId);

/** "Lyre_14" → "Lyre"; an ability the game has no name for is called by its id. */
export const abilityName = (abilityId: string): string => {
  const id = abilityId.replace(LEVELS, "");
  return (
    ABILITY_NAMES[id] ??
    ABILITY_NAMES[abilityId] ??
    splitCamel(id.replaceAll("_", " "))
  );
};

/** "battle_status_effect" ids: "BleedDamageTakenDebuff" → "Bleed Damage Taken Debuff". */
export const statusName = (statusId: string): string =>
  splitCamel(statusId.replaceAll("_", " "));
