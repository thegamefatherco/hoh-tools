/**
 * Extracts the compact game data the equipment advisor needs from the raw game exports.
 *
 * Inputs (input/exports, game data 1.60.2):
 *   Equipment*DefinitionDTO.json, EquipmentCapRequirementDTO.json   items, sets, values, embers
 *   UnitStatAttributeDefinitionDTO.json                              attribute -> unit stat, calc
 *   Hero{,StarUp,Unit,Class}DefinitionDTO.json                       hero class and rarity
 *   loca/Base.*.json                                                 display names
 *
 * Output: src/generated/gamedata.json (see src/gamedata-types.ts).
 *
 * Usage: bun scripts/build-data.ts
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
  AttributeDef,
  Calc,
  GameData,
  HeroDef,
  RarityDef,
  SetBonus,
  SetDef,
  SlotAttributes,
  SlotDef,
  Weights,
} from "../src/gamedata-types.ts";

interface Typed {
  "@type": string;
}
interface Reference extends Typed {
  id?: string;
}
interface RawFixedPoint {
  raw_value?: string;
}
interface RawBoost {
  calculation?: string;
  unit_stat_definition_id: string;
  value?: RawFixedPoint;
}
interface RawAttribute {
  calculation?: string;
  definition_id: string;
  unit_stat_definition_id: string;
}
interface RawSet {
  definition_id: string;
  equipment_slot_group_definition_id: string;
  set_bonus_boosts?: RawBoost[];
  tier?: number;
}
interface RawSlotType {
  definition_id: string;
  equipment_slot_group_definition_id: string;
  order?: number;
}
interface RawConstants {
  progression_by_rarity_definition_id: Record<
    string,
    {
      equipment_main_attribute_value_definition_id: string;
      equipment_progression_setup_definition_id: string;
    }
  >;
  sale_definition_id_by_rarity_definition_id: Record<string, string>;
}
interface RawMainValues {
  definition_id: string;
  stat_values_by_unit_stat_attribute_definition_id: Record<
    string,
    { progression: number[] }
  >;
}
interface RawProgressionSetup {
  definition_id: string;
  max_level: number;
  sub_attribute_unlocks?: number[];
}
interface RawAmount {
  amount?: string;
  definition_id?: string;
  resource?: string;
}
interface RawSale {
  by_equipment_level: Record<string, { rewards?: RawAmount[] }>;
  id: string;
}
interface RawUnequip {
  by_equipment_level: Record<string, { costs?: RawAmount[] }>;
  id: string;
}
interface RawRecommendation {
  attributes_by_slot_definition_id: Record<
    string,
    {
      main_attribute_definition_ids?: string[];
      sub_attribute_definition_ids?: string[];
    }
  >;
  auto_equip_min_gain: number;
  potential_sub_attribute_value_by_attribute_definition_id: Record<
    string,
    number
  >;
  stat_points_by_hero_definition_id: Record<
    string,
    { points_by_unit_stat_definition_id?: Record<string, number> }
  >;
  thumbs_up_min_fit: number;
}
interface RawCap {
  max_equipment_owned: number;
}
interface RawHero {
  components?: Reference[];
  definition_id: string;
  unit_definition_id?: string;
}
interface RawUnit {
  components?: Reference[];
  id: string;
}

type Loca = Record<string, string[]>;

const PACKAGE_ROOT = path.join(import.meta.dirname, "..");
const EXPORTS_DIR = path.join(PACKAGE_ROOT, "input", "exports");
const LOCA_DIR = path.join(EXPORTS_DIR, "loca");
const OUT_FILE = path.join(PACKAGE_ROOT, "src", "generated", "gamedata.json");

const VERSION = "1.60.2";
const FIXED_POINT_ONE = 65_536;
const EMBERS = "resource.embers";
const DESC_SEPARATOR = " and ";
const PERCENT_SIGN = "%";

/**
 * Value of a sub roll of 1.0 per attribute. Not in any export: read off the game's item tooltips.
 * `tests/stats.test.ts` checks `rolled_value × max` against every fixture item's raw value.
 */
const SUB_MAX: Readonly<Record<string, number>> = {
  Attack: 25,
  AttackBonus: 0.05,
  AttackSpeed: 0.1,
  BaseDamageBonus: 0.04,
  CritChance: 0.04,
  CritDamage: 0.1,
  Defense: 25,
  DefenseBonus: 0.05,
  InitialFocusInSecondsBonus: 1,
  MaxHitPoints: 200,
  MaxHitPointsBonus: 0.04,
};

const LOCA_FILES = [
  "Base.EquipmentSets",
  "Base.EquipmentSlotNames",
  "Base.HeroClass",
  "Base.Heroes",
  "Base.Rarities",
  "Base.UnitStats",
] as const;

const RARITY_LOCA = ["Uncommon", "Rare", "Epic", "Legendary"] as const;

const readJson = async <T>(file: string): Promise<T> =>
  JSON.parse(await readFile(file, "utf-8")) as T;

const readExport = <T>(name: string): Promise<T> =>
  readJson<T>(path.join(EXPORTS_DIR, name));

const strip = (id: string): string => id.slice(id.indexOf(".") + 1);

const rarityNumber = (id: string): number =>
  Number(id.slice(id.lastIndexOf(".") + 1).replace("rarity_", ""));

const fixed = (point: RawFixedPoint | undefined): number =>
  Number(point?.raw_value ?? "0") / FIXED_POINT_ONE;

const calcOf = (calculation: string | undefined): Calc => {
  if (calculation === undefined || calculation === "ADD") {
    return "add";
  }
  if (calculation === "MULTIPLY") {
    return "mul";
  }
  throw new Error(`Unsupported calculation ${calculation}`);
};

const referenceId = (
  components: Reference[] | undefined,
  prefix: string
): string | undefined =>
  components?.find((component) => component.id?.startsWith(prefix))?.id;

const byLevel = (
  levels: Record<string, { costs?: RawAmount[]; rewards?: RawAmount[] }>,
  maxLevel: number
): number[] => {
  const out: number[] = [];
  for (let level = 1; level <= maxLevel; level += 1) {
    const entry = levels[String(level)];
    const amounts = [...(entry?.costs ?? []), ...(entry?.rewards ?? [])];
    let embers = 0;
    for (const amount of amounts) {
      if ((amount.resource ?? amount.definition_id) === EMBERS) {
        // A missing amount is the proto3 default 0, and costs are stored as positive numbers.
        embers += Math.abs(Number(amount.amount ?? "0"));
      }
    }
    out.push(embers);
  }
  return out;
};

const [
  rawAttributes,
  rawSets,
  rawSlots,
  [rawConstants],
  rawMainValues,
  rawSetups,
  rawSales,
  rawUnequips,
  [rawRecommendation],
  [rawCap],
  rawHeroes,
  rawStarUps,
  rawUnits,
] = await Promise.all([
  readExport<RawAttribute[]>("UnitStatAttributeDefinitionDTO.json"),
  readExport<RawSet[]>("EquipmentSetDefinitionDTO.json"),
  readExport<RawSlotType[]>("EquipmentSlotTypeDefinitionDTO.json"),
  readExport<RawConstants[]>("EquipmentConstantsDefinitionDTO.json"),
  readExport<RawMainValues[]>("EquipmentMainAttributeValueDefinitionDTO.json"),
  readExport<RawProgressionSetup[]>(
    "EquipmentProgressionSetupDefinitionDTO.json"
  ),
  readExport<RawSale[]>("EquipmentSaleDefinitionDTO.json"),
  readExport<RawUnequip[]>("EquipmentUnequipDefinitionDTO.json"),
  readExport<RawRecommendation[]>("EquipmentRecommendationDefinitionDTO.json"),
  readExport<RawCap[]>("EquipmentCapRequirementDTO.json"),
  readExport<RawHero[]>("HeroDefinitionDTO.json"),
  readExport<RawHero[]>("HeroStarUpDefinitionDTO.json"),
  readExport<RawUnit[]>("HeroUnitDefinitionDTO.json"),
]);

if (
  rawConstants === undefined ||
  rawRecommendation === undefined ||
  rawCap === undefined
) {
  throw new Error("Missing equipment constants, recommendation or cap export");
}

const loca: Loca = Object.assign(
  {},
  ...(await Promise.all(
    LOCA_FILES.map((file) =>
      readJson<Loca>(path.join(LOCA_DIR, `${file}.json`))
    )
  ))
) as Loca;

const potentials =
  rawRecommendation.potential_sub_attribute_value_by_attribute_definition_id;

const attributes: AttributeDef[] = rawAttributes
  .map((raw): AttributeDef => {
    const id = strip(raw.definition_id);
    const out: AttributeDef = {
      calc: calcOf(raw.calculation),
      id,
      stat: strip(raw.unit_stat_definition_id),
    };
    const potential = potentials[raw.definition_id];
    if (potential !== undefined) {
      out.potential = potential;
    }
    const subMax = SUB_MAX[id];
    if (subMax !== undefined) {
      out.subMax = subMax;
    }
    return out;
  })
  .toSorted((left, right) => left.id.localeCompare(right.id));

/** The calcs the stat's attributes use: a stat with both has flat and percentage attributes. */
const calcsByStat = new Map<string, Set<Calc>>();
for (const attribute of attributes) {
  const calcs = calcsByStat.get(attribute.stat) ?? new Set<Calc>();
  calcs.add(attribute.calc);
  calcsByStat.set(attribute.stat, calcs);
}

/**
 * Set bonuses carry no calculation (the proto3 default ADD), yet the game shows some as
 * percentages: Warrior "Attack +2.5%" (0.025) next to Hunter "Attack +15". For a stat with both
 * flat and percentage attributes, the set's description decides; a stat with only percentage
 * attributes (BaseDamage) is a percentage; anything else adds.
 */
const setBonusCalc = (
  boost: RawBoost,
  descSegment: string | undefined
): Calc => {
  if (boost.calculation !== undefined) {
    return calcOf(boost.calculation);
  }
  const calcs = calcsByStat.get(strip(boost.unit_stat_definition_id));
  if (calcs?.has("add") === true && calcs.has("mul")) {
    if (descSegment === undefined) {
      throw new Error(
        `No description to tell flat from percent for ${boost.unit_stat_definition_id}`
      );
    }
    return descSegment.includes(PERCENT_SIGN) ? "mul" : "add";
  }
  return calcs?.has("mul") === true && !calcs.has("add") ? "mul" : "add";
};

const sets: SetDef[] = rawSets
  .map((raw): SetDef => {
    const boosts = raw.set_bonus_boosts ?? [];
    const desc = loca[`Base.EquipmentSets.${raw.definition_id}_Desc`]?.[0];
    const segments = desc?.split(DESC_SEPARATOR);
    if (segments !== undefined && segments.length !== boosts.length) {
      throw new Error(
        `${raw.definition_id}: ${boosts.length} bonuses but description "${desc}"`
      );
    }
    return {
      bonuses: boosts.map((boost, index): SetBonus => ({
        calc: setBonusCalc(boost, segments?.[index]),
        stat: strip(boost.unit_stat_definition_id),
        value: fixed(boost.value),
      })),
      group: strip(raw.equipment_slot_group_definition_id),
      id: strip(raw.definition_id),
      tier: raw.tier ?? 0,
    };
  })
  .toSorted((left, right) => left.id.localeCompare(right.id));

const slots: SlotDef[] = rawSlots
  .map((raw): SlotDef => ({
    group: strip(raw.equipment_slot_group_definition_id),
    id: strip(raw.definition_id),
    order: raw.order ?? 0,
  }))
  .toSorted((left, right) => left.order - right.order);

const findById = <T extends { definition_id?: string; id?: string }>(
  list: readonly T[],
  id: string
): T => {
  const found = list.find((item) => (item.definition_id ?? item.id) === id);
  if (found === undefined) {
    throw new Error(`Missing definition ${id}`);
  }
  return found;
};

const rarities: RarityDef[] = Object.entries(
  rawConstants.progression_by_rarity_definition_id
)
  .map(([rarityId, progression]): RarityDef => {
    const id = rarityNumber(rarityId);
    const setup = findById(
      rawSetups,
      progression.equipment_progression_setup_definition_id
    );
    const values = findById(
      rawMainValues,
      progression.equipment_main_attribute_value_definition_id
    );
    const saleId =
      rawConstants.sale_definition_id_by_rarity_definition_id[rarityId];
    if (saleId === undefined) {
      throw new Error(`No sale definition for ${rarityId}`);
    }
    const sale = findById(rawSales, saleId);
    const unequip = findById(rawUnequips, `equipment_unequip.rarity_${id}`);
    const main: Record<string, number[]> = {};
    for (const [attribute, { progression: levels }] of Object.entries(
      values.stat_values_by_unit_stat_attribute_definition_id
    ).toSorted(([left], [right]) => left.localeCompare(right))) {
      if (levels.length !== setup.max_level) {
        throw new Error(
          `${values.definition_id} ${attribute}: ${levels.length} levels, max level ${setup.max_level}`
        );
      }
      main[strip(attribute)] = levels;
    }
    return {
      id,
      main,
      maxLevel: setup.max_level,
      sale: byLevel(sale.by_equipment_level, setup.max_level),
      subUnlocks: setup.sub_attribute_unlocks ?? [],
      unequip: byLevel(unequip.by_equipment_level, setup.max_level),
    };
  })
  .toSorted((left, right) => left.id - right.id);

const slotAttributes: Record<string, SlotAttributes> = {};
for (const slot of slots) {
  const raw =
    rawRecommendation.attributes_by_slot_definition_id[
      `equipment_slot_type.${slot.id}`
    ];
  const sub = (raw?.sub_attribute_definition_ids ?? []).map(strip);
  for (const attribute of sub) {
    if (SUB_MAX[attribute] === undefined) {
      throw new Error(`No sub roll maximum for ${attribute}`);
    }
  }
  slotAttributes[slot.id] = {
    main: (raw?.main_attribute_definition_ids ?? []).map(strip),
    sub,
  };
}

const weightsFor = (key: string): Weights => {
  const points =
    rawRecommendation.stat_points_by_hero_definition_id[key]
      ?.points_by_unit_stat_definition_id ?? {};
  const weights: Weights = {};
  for (const [stat, value] of Object.entries(points).toSorted(
    ([left], [right]) => left.localeCompare(right)
  )) {
    weights[strip(stat)] = value;
  }
  return weights;
};

const unitRarity = new Map<string, number>();
for (const unit of rawUnits) {
  const rarity = referenceId(unit.components, "unit_rarity.");
  if (rarity !== undefined) {
    unitRarity.set(unit.id, rarityNumber(rarity));
  }
}

const heroDef = (raw: RawHero): HeroDef => ({
  class: strip(referenceId(raw.components, "hero_class.") ?? "."),
  id: strip(raw.definition_id),
  rarity: unitRarity.get(raw.unit_definition_id ?? "") ?? 0,
  weights: weightsFor(raw.definition_id),
});

const byId = (left: { id: string }, right: { id: string }): number =>
  left.id.localeCompare(right.id);

const heroes = rawHeroes.map(heroDef).toSorted(byId);
const starUps = rawStarUps.map(heroDef).toSorted(byId);

const stats = new Set<string>();
for (const attribute of attributes) {
  stats.add(attribute.stat);
}
for (const set of sets) {
  for (const bonus of set.bonuses) {
    stats.add(bonus.stat);
  }
}
for (const hero of [...heroes, ...starUps]) {
  for (const stat of Object.keys(hero.weights)) {
    stats.add(stat);
  }
}

const nameKeys: string[] = [
  ...heroes.map((hero) => `Base.Heroes.hero.${hero.id}_Name`),
  ...[...heroes, ...starUps].map((hero) => `Base.HeroClass.${hero.class}`),
  ...sets.flatMap((set) => [
    `Base.EquipmentSets.equipment_set.${set.id}_Name`,
    `Base.EquipmentSets.equipment_set.${set.id}_Desc`,
    ...slots.map(
      (slot) => `Base.EquipmentSets.equipment_set.${set.id}_${slot.id}_Name`
    ),
  ]),
  ...slots.map((slot) => `Base.EquipmentSlotNames.${slot.id}`),
  ...[...stats].flatMap((stat) => [
    `Base.UnitStats.unit_stat.${stat}`,
    `Base.UnitStats.unit_stat.${stat}_Percent`,
  ]),
  ...RARITY_LOCA.map((rarity) => `Base.Rarities.${rarity}`),
];

const names: Record<string, string> = {};
for (const key of [...new Set(nameKeys)].toSorted()) {
  const text = loca[key]?.[0];
  if (text !== undefined) {
    names[key] = text;
  }
}

const data: GameData = {
  attributes,
  autoEquipMinGain: rawRecommendation.auto_equip_min_gain,
  cap: rawCap.max_equipment_owned,
  heroes,
  names,
  rarities,
  sets,
  slotAttributes,
  slots,
  starUps,
  thumbsUpMinFit: rawRecommendation.thumbs_up_min_fit,
  version: VERSION,
};

await mkdir(path.dirname(OUT_FILE), { recursive: true });
await writeFile(OUT_FILE, `${JSON.stringify(data)}\n`);

process.stdout.write(
  `gamedata: ${sets.length} sets, ${heroes.length} heroes, ${starUps.length} star-ups, ${Object.keys(names).length} names -> ${path.relative(PACKAGE_ROOT, OUT_FILE)}\n`
);
