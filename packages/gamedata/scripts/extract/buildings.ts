/**
 * Extracts the names alerts use for buildings and what they make.
 *
 * Inputs (`SOURCES.buildings` in scripts/sources.ts):
 *   gamedesign/BuildingDefinitionDTO.json  building types and productions
 *   gamedesign/CityDefinitionDTO.json      cities, for the cultures
 *   loca/Base.Buildings, Base.BuildingTypes, Base.Resources
 *
 * Output: src/buildings/data.json (see src/buildings/types.ts).
 *
 * Usage: bun scripts/extract/buildings.ts (or `bun run update` for every feature)
 */
import type { BuildingData } from "../../src/buildings/types.ts";
import { sourceReader, writeData } from "../lib.ts";

interface RawProduction {
  "@type": string;
  finish?: { rewards?: { resource?: string }[] };
  id?: string;
}
interface RawBuilding {
  components: RawProduction[];
  id: string;
  type: string;
}

const PRODUCTION_TYPE = "type.googleapis.com/ProductionComponentDTO";
const LEVEL = /_\d+$/u;
const WORD_BREAK = /_+|(?<=[a-z\d])(?=[A-Z])/gu;

const source = sourceReader("buildings");
const [rawBuildings, rawCities, loca] = await Promise.all([
  source.gamedesign<RawBuilding[]>("BuildingDefinitionDTO.json"),
  source.gamedesign<{ id: string }[]>("CityDefinitionDTO.json"),
  source.loca(),
]);

/** Some buildings only have a name for their first level, and a few have none. */
const nameOf = (id: string): string =>
  loca[`Base.Buildings.Building_${id}_Name`]?.[0] ??
  loca[`Base.Buildings.Building_${id.replace(LEVEL, "_1")}_Name`]?.[0] ??
  id.replace(LEVEL, "").replaceAll(WORD_BREAK, " ");

const buildings: BuildingData["buildings"] = {};
const goods: BuildingData["goods"] = {};
const producers: BuildingData["producers"] = {};
for (const building of rawBuildings) {
  const id = building.id.replace("building.Building_", "");
  buildings[id] = [nameOf(id), building.type];
  const productions = building.components.filter(
    (component) => component["@type"] === PRODUCTION_TYPE
  );
  if (productions.length === 0) {
    continue;
  }
  const typeNames = loca[`Base.BuildingTypes.${building.type}_Name`];
  producers[building.type] = typeNames?.[1] ?? typeNames?.[0] ?? building.type;
  const made = productions.flatMap((production) => {
    const resource = (production.finish?.rewards ?? [])
      .find((reward) => reward.resource !== undefined)
      ?.resource?.replace("resource.", "");
    const names = loca[`Base.Resources.${resource}_Name`];
    const name = names?.[1] ?? names?.[0];
    return name === undefined || production.id === undefined
      ? []
      : [[production.id.replace("production.", ""), name] as const];
  });
  // The name of a home or a farm already says what it makes.
  if (new Set(made.map(([, name]) => name)).size > 1) {
    Object.assign(goods, Object.fromEntries(made));
  }
}

const cultures = [
  ...new Set(
    rawCities.map(({ id }) => id.replace("city.City_", "").split("_")[0] ?? id)
  ),
].toSorted();

const data: BuildingData = { buildings, cultures, goods, producers };
const outFile = await writeData("buildings", data);

process.stdout.write(
  `buildings: ${Object.keys(buildings).length} buildings, ${Object.keys(goods).length} goods, ${cultures.length} cultures -> ${outFile}\n`
);
