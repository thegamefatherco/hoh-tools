import { AGE_IDS, AGE_LABELS } from "./ages.ts";
import type { GameData, RawBuilding, RawCity } from "./gamedata-types.ts";
import gamedataJson from "./generated/gamedata.json" with { type: "json" };

export { AGE_IDS, AGE_LABELS } from "./ages.ts";
export type {
  RawBuilding,
  RawCity,
  RawCultureArea,
  RawExpansion,
} from "./gamedata-types.ts";

// The JSON import widens the compact tuples to arrays; `scripts/build-data.ts` guarantees the shape.
const GAME_DATA = gamedataJson as unknown as GameData;

export const BUILDINGS: readonly RawBuilding[] = GAME_DATA.buildings;
export const CITIES: readonly RawCity[] = GAME_DATA.cities;

const BUILDING_INDEX = new Map(
  BUILDINGS.map((building) => [building.id, building])
);
const CITY_INDEX = new Map(CITIES.map((city) => [city.id, city]));

export const DEFAULT_CITY = "Capital";

/** Capital first, then alphabetical. */
export const CITY_IDS: readonly string[] = CITIES.map(
  (city) => city.id
).toSorted((left, right) => {
  if (left === DEFAULT_CITY) {
    return -1;
  }
  if (right === DEFAULT_CITY) {
    return 1;
  }
  return left.localeCompare(right);
});

export const buildingById = (id: string): RawBuilding | undefined =>
  BUILDING_INDEX.get(id);

export const cityById = (id: string): RawCity | undefined => CITY_INDEX.get(id);

/** Placed only by expansion rewards, never chosen by the player. */
export const AUTO_TYPES: ReadonlySet<string> = new Set([
  "presetIrrigation",
  "ritualSite",
  "extractionPoint",
]);

const LOWER_UPPER = /(?<lower>[a-z])(?<upper>[A-Z])/gu;
const UPPER_WORD = /(?<upper>[A-Z])(?<word>[A-Z][a-z])/gu;
const DIGITS_ONLY = /^\d+$/u;
const FIRST_CHAR = /^./u;
const CITY_CITY_HALL = /^City City Hall/u;

export const splitCamel = (text: string): string =>
  text
    .replaceAll(LOWER_UPPER, "$<lower> $<upper>")
    .replaceAll(UPPER_WORD, "$<upper> $<word>");

export const capitalize = (text: string): string =>
  text.replace(FIRST_CHAR, (first) => first.toUpperCase());

/** The id minus its age prefix and trailing number, camel case split: "Home Average". */
export const baseName = (building: RawBuilding): string => {
  const { a: age, id } = building;
  const rest =
    age !== "" && id.startsWith(`${age}_`) ? id.slice(age.length + 1) : id;
  const parts = rest.split("_");
  if (DIGITS_ONLY.test(parts.at(-1) ?? "")) {
    parts.pop();
  }
  return parts.map(splitCamel).join(" ").replace(CITY_CITY_HALL, "City Hall");
};

export const ageLabel = (age: string): string =>
  AGE_LABELS[age] ?? splitCamel(age);

/** "Home Average · Late Gothic Era · Lv 42" */
export const displayName = (building: RawBuilding): string => {
  const parts = [baseName(building)];
  const age = AGE_LABELS[building.a];
  if (age !== undefined) {
    parts.push(age);
  }
  if (building.lv !== null) {
    parts.push(`Lv ${building.lv}`);
  }
  return parts.join(" · ");
};

export const typeLabel = (type: string): string => capitalize(splitCamel(type));

/** "Arabia_Petra" -> "Arabia · Petra" */
export const cityLabel = (id: string): string =>
  id.replaceAll("_", " · ").replaceAll(LOWER_UPPER, "$<lower> $<upper>");

/** Position of an age in game order; city-specific "ages" come first. */
export const ageOrder = (age: string): number =>
  (AGE_IDS as readonly string[]).indexOf(age);

export interface Limit {
  key: string;
  label: string;
  max: number;
}

interface LimitRule {
  limit: (building: RawBuilding) => Limit | null;
}

/**
 * Per-city building limits stated by the player; they are not in any export, so they are a
 * rule table that can grow (specials, collectables and evolving buildings are unconfirmed).
 */
const LIMIT_RULES: readonly LimitRule[] = [
  {
    limit: (building) =>
      building.t === "cityHall"
        ? { key: "cityHall", label: "City Hall", max: 1 }
        : null,
  },
  {
    limit: (building) =>
      building.t === "barracks" && building.g !== null
        ? { key: building.g, label: capitalize(splitCamel(building.g)), max: 1 }
        : null,
  },
];

export const limitOf = (building: RawBuilding): Limit | null => {
  for (const rule of LIMIT_RULES) {
    const limit = rule.limit(building);
    if (limit !== null) {
      return limit;
    }
  }
  return null;
};

export interface Term {
  /** Base output per hour (0 for percent-type terms). */
  base: number;
  /** Resource key ("coins", "food", "dirham"), "goods", or a building type for percent terms. */
  category: string;
  /** Bonus per hour = k × effective happiness. */
  k: number;
  /** The bonus is a percentage effect (barracks), not units per hour. */
  percent: boolean;
}

const PERCENT = 100;

/** The objective terms of a building (§4.3). */
export const termsOf = (building: RawBuilding): Term[] => {
  if (!building.m) {
    return [];
  }
  if (building.ef !== undefined) {
    return Object.entries(building.ef).map(
      ([category, [rate, amount, cycle]]) => ({
        base: cycle ? amount / cycle : 0,
        category,
        k: rate,
        percent: false,
      })
    );
  }
  if (building.f === undefined) {
    return [];
  }
  const recipe = building.rc?.[0];
  if (building.t === "workshop" && recipe !== undefined) {
    const perHour = recipe[1] / recipe[2];
    return [
      {
        base: perHour,
        category: "goods",
        k: (perHour * building.f) / PERCENT,
        percent: false,
      },
    ];
  }
  return [
    { base: 0, category: building.t, k: building.f / PERCENT, percent: true },
  ];
};

/** The good a workshop level adds to its recipes (its last recipe), or null without recipe data. */
export const workshopProduct = (building: RawBuilding): string | null =>
  building.t === "workshop" ? (building.rc?.at(-1)?.[0] ?? null) : null;

/** Culture given by the definition, or null (dynamic culture needs user values). */
export const cultureOf = (building: RawBuilding): [number, number] | null =>
  Array.isArray(building.cu) ? building.cu : null;

export const hasCulture = (building: RawBuilding): boolean =>
  building.cu !== undefined;

/** Buildable in the city and chosen by the player. */
export const buildingsForCity = (cityId: string): RawBuilding[] =>
  BUILDINGS.filter(
    (building) => building.c.includes(cityId) && !AUTO_TYPES.has(building.t)
  );

/** The levels of a building's family buildable in the city, highest first (includes itself). */
export const levelSiblings = (
  building: RawBuilding,
  cityId: string
): RawBuilding[] => {
  const family = building.g ?? building.t;
  return buildingsForCity(cityId)
    .filter((other) => (other.g ?? other.t) === family)
    .toSorted((left, right) => (right.lv ?? 0) - (left.lv ?? 0));
};

const VERSION_TOKEN = /^V\d+$/u;
const MAX_CODE_LETTERS = 3;

/** Families whose derived codes would clash with another family in the same city. */
const CODE_OVERRIDES: Readonly<Record<string, string>> = {
  alchemist: "Al",
  artisan: "Ar",
  averageVineyard: "Vi",
  collectableAmphitheatre: "Am",
  collectableSchoolV2: "Sch",
  largeCulture: "LaC",
  littleCulture: "LiC",
  premiumPier: "PPi",
  premiumPlantation: "PPl",
  presetFountain: "PFo",
  priestHome: "PrH",
  spiceMerchant: "SpM",
  stoneMason: "StM",
  vintner: "Vn",
};

/** Family key split into words, without the "collectable" prefix or a version suffix. */
const familyWords = (building: RawBuilding): string[] => {
  const words = splitCamel(capitalize(building.g ?? building.t))
    .split(" ")
    .filter((word) => !VERSION_TOKEN.test(word));
  if (words.length > 1 && words[0] === "Collectable") {
    words.shift();
  }
  return words;
};

const codeCache = new Map<string, string>();

/** Map label code, unique per family within a city: H home, RF rural farm, DF domestic farm, … */
export const buildingCode = (building: RawBuilding): string => {
  const family = building.g ?? building.t;
  const cached = codeCache.get(family);
  if (cached !== undefined) {
    return cached;
  }
  const words = familyWords(building);
  if (words.length > 1 && words[0] === "Average") {
    words.shift();
  }
  const code =
    CODE_OVERRIDES[family] ??
    words
      .slice(0, MAX_CODE_LETTERS)
      .map((word) => word.charAt(0).toUpperCase())
      .join("");
  codeCache.set(family, code);
  return code;
};

/** Family name for the map legend: "Rural Farm", "Average Home". */
export const familyName = (building: RawBuilding): string =>
  familyWords(building).join(" ");

/** The default weight of a category: barracks are ignored until the player opts in. */
export const defaultWeight = (category: string): number =>
  category === "barracks" ? 0 : 1;

const CATEGORY_NAMES: Readonly<Record<string, string>> = {
  barracks: "Barracks (effect)",
  coins: "Coins",
  food: "Food",
  goods: "Workshop goods",
};
const UNDERSCORES = /_/gu;
const WORD_START = /\b\w/gu;

export const categoryName = (category: string): string =>
  CATEGORY_NAMES[category] ??
  category
    .replaceAll(UNDERSCORES, " ")
    .replaceAll(WORD_START, (first) => first.toUpperCase());

const CATEGORY_ORDER = ["coins", "food", "goods"];
const OTHER_RANK = 5;
const BARRACKS_RANK = 10;

const categoryRank = (category: string): number => {
  const index = CATEGORY_ORDER.indexOf(category);
  if (index !== -1) {
    return index;
  }
  return category === "barracks" ? BARRACKS_RANK : OTHER_RANK;
};

/** Coins, food, goods first; barracks last; others alphabetically in between. */
export const compareCategories = (left: string, right: string): number =>
  categoryRank(left) - categoryRank(right) || left.localeCompare(right);
