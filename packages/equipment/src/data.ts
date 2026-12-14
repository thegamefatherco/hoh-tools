import type {
  AttributeDef,
  Calc,
  GameData,
  GrowthDef,
  GrowthStat,
  HeroDef,
  RarityDef,
  SetDef,
  SlotAttributes,
  SlotDef,
  Weights,
} from "./gamedata-types.ts";
import gamedataJson from "./generated/gamedata.json" with { type: "json" };

export { GROWTH_STATS, HERO_COLORS } from "./gamedata-types.ts";
export type {
  AttributeDef,
  Calc,
  GameData,
  GrowthDef,
  GrowthStat,
  HeroColor,
  HeroDef,
  RarityDef,
  SetBonus,
  SetDef,
  SlotAttributes,
  SlotDef,
  Weights,
} from "./gamedata-types.ts";

// The JSON import widens the literal unions; `scripts/build-data.ts` guarantees the shape.
export const GAME_DATA = gamedataJson as unknown as GameData;

export const SLOTS: readonly SlotDef[] = GAME_DATA.slots;
export const SETS: readonly SetDef[] = GAME_DATA.sets;
export const HEROES: readonly HeroDef[] = GAME_DATA.heroes;
export const STAR_UPS: readonly HeroDef[] = GAME_DATA.starUps;
export const ATTRIBUTES: readonly AttributeDef[] = GAME_DATA.attributes;
export const RARITIES: readonly RarityDef[] = GAME_DATA.rarities;

/** How the hero stats grow with level and ascension. */
export const GROWTH: Readonly<Record<GrowthStat, GrowthDef>> = GAME_DATA.growth;

export const SLOT_IDS: readonly string[] = SLOTS.map((slot) => slot.id);

/** Slot groups in display order: Armament (Hand, Garment), Adornment (Hat, Neck, Ring). */
export const GROUPS: ReadonlyMap<string, readonly string[]> = (() => {
  const groups = new Map<string, string[]>();
  for (const slot of SLOTS) {
    const members = groups.get(slot.group) ?? [];
    members.push(slot.id);
    groups.set(slot.group, members);
  }
  return groups;
})();

/** Most items a player may own. */
export const EQUIPMENT_CAP = GAME_DATA.cap;
/** Least fit for the game's "thumbs up" on an item. */
export const THUMBS_UP_MIN_FIT = GAME_DATA.thumbsUpMinFit;
/** Least gain for the game's auto-equip to swap a piece. */
export const AUTO_EQUIP_MIN_GAIN = GAME_DATA.autoEquipMinGain;

const indexById = <T extends { id: string }>(
  list: readonly T[]
): ReadonlyMap<string, T> => new Map(list.map((item) => [item.id, item]));

const SLOT_INDEX = indexById(SLOTS);
const SET_INDEX = indexById(SETS);
const HERO_INDEX = indexById(HEROES);
const STAR_UP_INDEX = indexById(STAR_UPS);
const ATTRIBUTE_INDEX = indexById(ATTRIBUTES);
const RARITY_INDEX = new Map(RARITIES.map((rarity) => [rarity.id, rarity]));

export const slotById = (id: string): SlotDef | undefined => SLOT_INDEX.get(id);
export const setById = (id: string): SetDef | undefined => SET_INDEX.get(id);
export const heroById = (id: string): HeroDef | undefined => HERO_INDEX.get(id);
export const starUpById = (id: string): HeroDef | undefined =>
  STAR_UP_INDEX.get(id);
export const attributeById = (id: string): AttributeDef | undefined =>
  ATTRIBUTE_INDEX.get(id);
export const rarityById = (id: number): RarityDef | undefined =>
  RARITY_INDEX.get(id);

/** The group a slot belongs to ("Armament", "Adornment"). */
export const groupOf = (slot: string): string => {
  const def = SLOT_INDEX.get(slot);
  if (def === undefined) {
    throw new Error(`Unknown equipment slot ${slot}`);
  }
  return def.group;
};

export const slotAttributes = (slot: string): SlotAttributes =>
  GAME_DATA.slotAttributes[slot] ?? { main: [], sub: [] };

const EMPTY_WEIGHTS: Weights = {};

/**
 * The game's recommendation points for a hero: the star-up's when the hero has been starred
 * up (`hero_star_up.XLegendary`), else the hero's own. Empty when the game has none.
 */
export const heroWeights = (hero: {
  id: string;
  starUpId: string | null;
}): Weights => {
  if (hero.starUpId !== null) {
    const starUp = STAR_UP_INDEX.get(hero.starUpId);
    if (starUp !== undefined && Object.keys(starUp.weights).length > 0) {
      return starUp.weights;
    }
  }
  return HERO_INDEX.get(hero.id)?.weights ?? EMPTY_WEIGHTS;
};

const requireRarity = (rarity: number): RarityDef => {
  const def = RARITY_INDEX.get(rarity);
  if (def === undefined) {
    throw new Error(`Unknown equipment rarity ${rarity}`);
  }
  return def;
};

export const maxLevel = (rarity: number): number =>
  requireRarity(rarity).maxLevel;

const atLevel = (values: readonly number[], level: number): number =>
  values[Math.min(Math.max(level, 1), values.length) - 1] ?? 0;

/** Embers received for selling an item. */
export const saleEmbers = (rarity: number, level: number): number =>
  atLevel(requireRarity(rarity).sale, level);

// Display names --------------------------------------------------------------------------

const LOWER_UPPER = /(?<lower>[a-z])(?<upper>[A-Z])/gu;
const UPPER_WORD = /(?<upper>[A-Z])(?<word>[A-Z][a-z])/gu;
const LETTER_DIGIT = /(?<letter>[A-Za-z])(?<digit>\d)/gu;
const RICH_TEXT_TAG = /<[^>]*>/gu;

/** "MaxHitPointsBonus" -> "Max Hit Points Bonus", the fallback for names missing from loca. */
export const splitCamel = (text: string): string =>
  text
    .replaceAll(LOWER_UPPER, "$<lower> $<upper>")
    .replaceAll(UPPER_WORD, "$<upper> $<word>")
    .replaceAll(LETTER_DIGIT, "$<letter> $<digit>");

const name = (key: string, fallback: string): string =>
  GAME_DATA.names[key] ?? fallback;

export const heroName = (heroId: string): string =>
  name(`Base.Heroes.hero.${heroId}_Name`, splitCamel(heroId));

const COLOR_NAMES: Readonly<Record<string, string>> = {
  blue: "Blue",
  green: "Green",
  purple: "Purple",
  red: "Red",
  yellow: "Yellow",
};

/** "Red" for "red"; "Unknown" for "". */
export const colorName = (color: string): string =>
  COLOR_NAMES[color] ?? "Unknown";

export const className = (classId: string): string =>
  name(`Base.HeroClass.${classId}`, splitCamel(classId));

/** "Heavy Infantry" for "HeavyInfantry". */
export const unitTypeName = (unitType: string): string =>
  name(`Base.UnitTypes.${unitType}_Name`, splitCamel(unitType));

/** Every hero class, sorted by display name. */
export const CLASS_IDS: readonly string[] = [
  ...new Set(HEROES.map((hero) => hero.class)),
]
  .filter((id) => id !== "")
  .toSorted((left, right) => className(left).localeCompare(className(right)));

export const setName = (setId: string): string =>
  name(`Base.EquipmentSets.equipment_set.${setId}_Name`, splitCamel(setId));

/** The set bonus as the game describes it, with its rich-text tags removed. */
export const setDescription = (setId: string): string =>
  name(`Base.EquipmentSets.equipment_set.${setId}_Desc`, "").replaceAll(
    RICH_TEXT_TAG,
    ""
  );

export const slotName = (slot: string): string =>
  name(`Base.EquipmentSlotNames.${slot}`, slot);

/** "Adventurer's Fedora". */
export const itemName = (setId: string, slot: string): string =>
  name(
    `Base.EquipmentSets.equipment_set.${setId}_${slot}_Name`,
    `${setName(setId)} ${slotName(slot)}`
  );

const RARITY_NAMES: Readonly<Record<number, string>> = {
  2: "Uncommon",
  3: "Rare",
  4: "Epic",
  5: "Legendary",
};

export const rarityName = (rarity: number): string => {
  const key = RARITY_NAMES[rarity];
  return key === undefined
    ? `Rarity ${rarity}`
    : name(`Base.Rarities.${key}`, key);
};

/** "Attack" for a flat boost, "Attack %" for a percentage one. */
export const statName = (stat: string, calc: Calc = "add"): string => {
  const base = name(`Base.UnitStats.unit_stat.${stat}`, splitCamel(stat));
  return calc === "mul"
    ? name(`Base.UnitStats.unit_stat.${stat}_Percent`, `${base} %`)
    : base;
};

/** The name of the stat an attribute boosts: "Attack %" for AttackBonus. */
export const attributeName = (attributeId: string): string => {
  const attribute = ATTRIBUTE_INDEX.get(attributeId);
  return attribute === undefined
    ? splitCamel(attributeId)
    : statName(attribute.stat, attribute.calc);
};
