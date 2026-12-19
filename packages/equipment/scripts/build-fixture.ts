/**
 * Cuts a startup capture's `EquipmentPush` and `HeroPush` (proto JSON) down to the fields the
 * advisor reads, in the same DTO shape, for the tests.
 *
 * Usage: bun scripts/build-fixture.ts <startupDir>
 *   startupDir holds EquipmentPush.json and HeroPush.json of a startup capture.
 * Output: fixtures/startup.json
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
  EquipmentDtoLike,
  EquipmentSubAttributeLike,
  HeroDtoLike,
  StatBoostLike,
} from "../src/model.ts";

export interface StartupFixture {
  equipments: EquipmentDtoLike[];
  heroes: HeroDtoLike[];
}

const PACKAGE_ROOT = path.join(import.meta.dirname, "..");
const OUT_FILE = path.join(PACKAGE_ROOT, "fixtures", "startup.json");

const startupDir = process.argv.at(2);
if (startupDir === undefined) {
  throw new Error(
    "Usage: bun scripts/build-fixture.ts <startupDir with EquipmentPush.json and HeroPush.json>"
  );
}

const readPush = async <T>(name: string): Promise<T> => {
  const parsed = JSON.parse(
    await readFile(path.join(startupDir, name), "utf-8")
  ) as unknown;
  // Captures hold every push of the type; the startup response has exactly one.
  const push = Array.isArray(parsed) ? (parsed[0] as unknown) : parsed;
  if (push === undefined || push === null) {
    throw new Error(`${name} holds no push`);
  }
  return push as T;
};

const boost = (raw: StatBoostLike | undefined): StatBoostLike | undefined =>
  raw?.value?.raw_value === undefined
    ? undefined
    : { value: { raw_value: String(raw.value.raw_value) } };

const sub = (raw: EquipmentSubAttributeLike): EquipmentSubAttributeLike => {
  const out: EquipmentSubAttributeLike = {
    unit_stat_attribute_definition_id: raw.unit_stat_attribute_definition_id,
    unlocked_at_level: raw.unlocked_at_level,
  };
  if (raw.unlocked === true) {
    out.unlocked = true;
    out.rolled_value = raw.rolled_value;
    out.stat_boost = boost(raw.stat_boost);
  }
  return out;
};

const equipment = (raw: EquipmentDtoLike): EquipmentDtoLike => {
  const out: EquipmentDtoLike = {
    equipment_rarity_definition_id: raw.equipment_rarity_definition_id,
    equipment_set_definition_id: raw.equipment_set_definition_id,
    equipment_slot_type_definition_id: raw.equipment_slot_type_definition_id,
    id: String(raw.id),
    level: raw.level,
    main_attribute: {
      stat_boost: boost(raw.main_attribute?.stat_boost),
      unit_stat_attribute_definition_id:
        raw.main_attribute?.unit_stat_attribute_definition_id,
    },
    sub_attributes: (raw.sub_attributes ?? []).map(sub),
  };
  if (raw.equipped_on_hero_definition_id) {
    out.equipped_on_hero_definition_id = raw.equipped_on_hero_definition_id;
  }
  return out;
};

const hero = (raw: HeroDtoLike): HeroDtoLike => {
  const out: HeroDtoLike = {
    ascension_level: raw.ascension_level ?? 0,
    awakening_level: raw.awakening_level ?? 0,
    hero_definition_id: raw.hero_definition_id,
    level: raw.level ?? 0,
  };
  if (raw.star_up_definition_id) {
    out.star_up_definition_id = raw.star_up_definition_id;
  }
  return out;
};

const [equipmentPush, heroPush] = await Promise.all([
  readPush<{ equipments?: EquipmentDtoLike[] }>("EquipmentPush.json"),
  readPush<{ unlocked?: HeroDtoLike[] }>("HeroPush.json"),
]);

const fixture: StartupFixture = {
  equipments: (equipmentPush.equipments ?? []).map(equipment),
  heroes: (heroPush.unlocked ?? []).map(hero),
};

await mkdir(path.dirname(OUT_FILE), { recursive: true });
await writeFile(OUT_FILE, `${JSON.stringify(fixture)}\n`);

process.stdout.write(
  `fixture: ${fixture.equipments.length} items, ${fixture.heroes.length} heroes -> ${path.relative(PACKAGE_ROOT, OUT_FILE)}\n`
);
