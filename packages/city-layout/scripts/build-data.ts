/**
 * Extracts the compact game data the city layout optimizer needs from the raw game exports.
 *
 * Inputs (input/exports):
 *   BuildingDefinitionDTO.json   footprints, culture, happiness effects, productions
 *   CityDefinitionDTO.json       expansion size, starting expansions, city culture areas
 *   ExpansionDefinitionDTO.json  expansion positions, kinds, water, fixed buildings
 *
 * Output: src/generated/gamedata.json (see src/gamedata-types.ts). Port of the reference
 * `extract.py`; tests/data.test.ts checks the output against the reference extract.
 *
 * Usage: bun scripts/build-data.ts
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { AGE_IDS } from "../src/ages.ts";
import type {
  ExpansionKind,
  FixedReward,
  GameData,
  RawBuilding,
  RawCity,
  RawCultureArea,
  RawEffects,
  RawExpansion,
  RawRecipe,
} from "../src/gamedata-types.ts";

interface RawReward {
  "@type": string;
  amount?: string;
  building_definition_id?: string;
  resource?: string;
  x?: number;
  y?: number;
}
interface RawComponent {
  "@type": string;
  duration?: string;
  dynamic_points_definition_id?: string;
  finish?: { rewards?: RawReward[] };
  points?: number;
  range?: number;
}
interface RawBuildingExport {
  age?: string;
  cities: string[];
  components: RawComponent[];
  expansion_sub_type?: string;
  group?: string;
  happiness_effect?: {
    effect?: number;
    effects?: Record<string, number>;
    max_happiness: number;
  };
  height: number;
  id: string;
  level?: number;
  type: string;
  width: number;
}
interface RawCityComponent {
  "@type": string;
  expansion_size?: number;
  height?: number;
  initial_grid_areas?: { id: string }[];
  points?: number;
  width?: number;
  x?: number;
  y?: number;
}
interface RawCityExport {
  build_menu_types?: string[];
  city_init_definition: { components: RawCityComponent[] };
  components?: RawCityComponent[];
  id: string;
}
interface RawExpansionExport {
  city: string;
  expansion_sub_type?: string;
  expansion_type?: string;
  finish?: { rewards?: RawReward[] };
  id: string;
  x: number;
  y: number;
}

const PACKAGE_ROOT = path.join(import.meta.dirname, "..");
const EXPORTS_DIR = path.join(PACKAGE_ROOT, "input", "exports");
const OUT_FILE = path.join(PACKAGE_ROOT, "src", "generated", "gamedata.json");

const SECONDS_PER_HOUR = 3600;
const RECIPE_HOURS_DECIMALS = 10_000;
const MAX_RECIPES = 8;
const WATER = "ExpansionSubType_WATER";
const TRAILING_S = /s$/u;

const readExport = async <T>(name: string): Promise<T> => {
  const text = await readFile(path.join(EXPORTS_DIR, name), "utf-8");
  return JSON.parse(text) as T;
};

const hours = (duration: string): number =>
  Number(duration.replace(TRAILING_S, "")) / SECONDS_PER_HOUR;

const stripResource = (id: string): string => id.replace("resource.", "");

const isType = (item: { "@type": string }, fragment: string): boolean =>
  item["@type"].includes(fragment);

const fixedRewardOf = (expansion: RawExpansionExport): FixedReward | null => {
  let reward: FixedReward | null = null;
  for (const item of expansion.finish?.rewards ?? []) {
    if (isType(item, "PlaceConstructedBuilding")) {
      reward = [
        (item.building_definition_id ?? "").replace("building.Building_", ""),
        item.x ?? 0,
        item.y ?? 0,
      ];
    }
  }
  return reward;
};

const kindOf = (expansion: RawExpansionExport): ExpansionKind => {
  const kind = (expansion.expansion_type ?? "").replace("ExpansionType_", "");
  return kind.slice(0, 1) as ExpansionKind;
};

const buildCity = (
  city: RawCityExport,
  expansions: RawExpansionExport[]
): RawCity => {
  let grid: RawCityComponent | undefined;
  for (const component of city.city_init_definition.components) {
    if (isType(component, "Grid")) {
      grid = component;
    }
  }
  if (grid === undefined) {
    throw new Error(`City ${city.id} has no initial grid component`);
  }
  const exp = expansions
    .filter((expansion) => expansion.city === city.id)
    .map((expansion): RawExpansion => ({
      n: expansion.id.replace("expansion.Expansion_", ""),
      r: fixedRewardOf(expansion),
      t: kindOf(expansion),
      w: expansion.expansion_sub_type === WATER ? 1 : 0,
      x: expansion.x,
      y: expansion.y,
    }));
  const areas = (city.components ?? [])
    .filter((component) => isType(component, "CultureArea"))
    .map((area): RawCultureArea => [
      area.x ?? 0,
      area.y ?? 0,
      area.width ?? 0,
      area.height ?? 0,
      area.points ?? 0,
    ]);
  return {
    areas,
    exp,
    id: city.id.replace("city.City_", ""),
    init: (grid.initial_grid_areas ?? []).map((area) =>
      area.id.replace("expansion.Expansion_", "")
    ),
    menu: city.build_menu_types ?? [],
    size: grid.expansion_size ?? 0,
  };
};

/** First production whose rewards contain the resource: [baseAmount, cycleHours]. */
const baseOf = (
  productions: RawComponent[],
  resource: string
): [number, number] | null => {
  for (const production of productions) {
    for (const reward of production.finish?.rewards ?? []) {
      if (reward.resource === resource) {
        return [
          Number(reward.amount ?? "0"),
          hours(production.duration ?? "0s"),
        ];
      }
    }
  }
  return null;
};

/** First resource reward of each production. */
const recipesOf = (productions: RawComponent[]): RawRecipe[] => {
  const recipes: RawRecipe[] = [];
  for (const production of productions) {
    const first = (production.finish?.rewards ?? []).find(
      (reward) => reward.resource !== undefined
    );
    if (first?.resource !== undefined) {
      const cycle =
        Math.round(hours(production.duration ?? "0s") * RECIPE_HOURS_DECIMALS) /
        RECIPE_HOURS_DECIMALS;
      recipes.push([
        stripResource(first.resource),
        Number(first.amount ?? "0"),
        cycle,
      ]);
    }
  }
  return recipes;
};

const cultureOf = (
  components: RawComponent[]
): RawBuilding["cu"] | undefined => {
  let culture: RawBuilding["cu"] | undefined;
  for (const component of components) {
    if (isType(component, "CultureComponentDTO")) {
      culture =
        component.range === undefined
          ? "dyn"
          : [component.range, component.points ?? 0];
    }
  }
  return culture;
};

const buildBuilding = (building: RawBuildingExport): RawBuilding => {
  const { components } = building;
  const out: RawBuilding = {
    a: (building.age ?? "").replace("age.", ""),
    c: building.cities.map((city) => city.replace("city.City_", "")),
    g: building.group ?? null,
    h: building.height,
    id: building.id.replace("building.Building_", ""),
    lv: building.level ?? null,
    t: building.type,
    w: building.width,
  };
  if (building.expansion_sub_type === WATER) {
    out.wa = 1;
  }
  if (!components.some((component) => isType(component, "MoveComponentDTO"))) {
    out.im = 1;
  }
  const culture = cultureOf(components);
  if (culture !== undefined) {
    out.cu = culture;
  }
  const productions = components.filter((component) =>
    isType(component, "ProductionComponentDTO")
  );
  const effect = building.happiness_effect;
  if (effect !== undefined) {
    out.m = effect.max_happiness;
    if (effect.effects === undefined) {
      out.f = effect.effect;
    } else {
      const effects: RawEffects = {};
      for (const [resource, rate] of Object.entries(effect.effects)) {
        const [amount, cycle] = baseOf(productions, resource) ?? [0, 1];
        effects[stripResource(resource)] = [rate, amount, cycle];
      }
      out.ef = effects;
    }
  }
  const recipes = recipesOf(productions);
  if (recipes.length > 0 && out.ef === undefined) {
    out.rc = recipes.slice(0, MAX_RECIPES);
  }
  return out;
};

const [rawBuildings, rawCities, rawExpansions] = await Promise.all([
  readExport<RawBuildingExport[]>("BuildingDefinitionDTO.json"),
  readExport<RawCityExport[]>("CityDefinitionDTO.json"),
  readExport<RawExpansionExport[]>("ExpansionDefinitionDTO.json"),
]);

const data: GameData = {
  ages: [...AGE_IDS],
  buildings: rawBuildings.map(buildBuilding),
  cities: rawCities.map((city) => buildCity(city, rawExpansions)),
};

await mkdir(path.dirname(OUT_FILE), { recursive: true });
await writeFile(OUT_FILE, `${JSON.stringify(data)}\n`);

process.stdout.write(
  `gamedata: ${data.cities.length} cities, ${data.buildings.length} buildings -> ${path.relative(PACKAGE_ROOT, OUT_FILE)}\n`
);
