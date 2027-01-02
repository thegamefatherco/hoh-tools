/**
 * Extracts every resource with a limit: what refills over time, what buildings store, and what has
 * a cap, except for what nobody waits for (`isLeftOut`). A new one in the game shows up in the
 * alerts after the next update, without code.
 *
 * Inputs (`SOURCES.resources` in scripts/sources.ts):
 *   gamedesign/ResourceDefinitionDTO.json        limits and refills
 *   gamedesign/ReworkedWonderDefinitionDTO.json  which wonders boost a refill
 *   gamedesign/BoostDefinitionDTO.json           by how much, per level
 *   loca/Base.Resources, Base.Buildings
 *
 * Output: src/resources/data.json (see src/resources/types.ts).
 *
 * Usage: bun scripts/extract/resources.ts (or `bun run update` for every feature)
 */
import type {
  LimitedResource,
  ResourceData,
  ResourceGroup,
  WonderBoost,
} from "../../src/resources/types.ts";
import { sourceReader, writeData } from "../lib.ts";

interface RawTrait {
  "@type": string;
  amount_per_unit?: number;
  base_capacity?: string;
  building?: string;
  /** "4800s". */
  duration?: string;
  max?: string;
  subscription_benefit?: string;
  subscription_capacity_multiplier?: number;
}
interface RawResource {
  cities?: string[];
  id: string;
  resource_type?: string;
  traits: RawTrait[];
}
interface RawWonder {
  components: { "@type": string; boost_definition_id?: string }[];
  id: string;
}
interface RawBoost {
  boost_type?: {
    "@type": string;
    modifier?: string;
    resource_definition_id?: string;
  };
  id: string;
  modifier?: { values?: { then?: { modifier?: number }; when: string }[] };
}

const TYPE_PREFIX = "type.googleapis.com/";
const RESOURCE_PREFIX = "resource.";
const MS_PER_SECOND = 1000;
const DAY_MS = 24 * 60 * 60 * MS_PER_SECOND;
const PACE_MODIFIER = "RegenerationTraitBoostModifier_DURATION";

/** The game has no text for these, or only a singular. */
const NAMES: Readonly<Record<string, string>> = {
  camel: "Camels",
  pvp_energy: "Arena Tokens",
  treasure_hunt_attempt: "Compasses",
};
const LEFT_OUT: ReadonlySet<string> = new Set([
  "negotiation_wildcard",
  "wonder_help_actions",
]);
const HERO_FRAGMENT = /_fragment$/u;

/** The order of the list. */
const GROUP_ORDER: readonly ResourceGroup[] = [
  "resources",
  "pvp",
  "stamina",
  "hunt",
  "historic",
  "events",
  "allied",
  "buildings",
];
const GROUP_BY_TYPE: Readonly<Record<string, ResourceGroup>> = {
  building_piece: "buildings",
  pvp: "pvp",
  treasure_hunt: "hunt",
};
/** The game has the same type for these and for what events use. */
const GROUP_BY_ID: Readonly<Record<string, ResourceGroup>> = {
  campaign_energy: "stamina",
  coins: "resources",
  food: "resources",
  research_points: "resources",
  time_keys: "historic",
  woa_stamina: "stamina",
};
const CAPITAL = "city.City_Capital";

const source = sourceReader("resources");
const [rawResources, rawWonders, rawBoosts, loca] = await Promise.all([
  source.gamedesign<RawResource[]>("ResourceDefinitionDTO.json"),
  source.gamedesign<RawWonder[]>("ReworkedWonderDefinitionDTO.json"),
  source.gamedesign<RawBoost[]>("BoostDefinitionDTO.json"),
  source.loca(),
]);

const boostById = new Map(rawBoosts.map((boost) => [boost.id, boost]));

const wonderBoosts = new Map<string, WonderBoost>();
for (const { components, id } of rawWonders) {
  for (const { boost_definition_id: boostId } of components) {
    const boost = boostById.get(boostId ?? "");
    const type = boost?.boost_type;
    if (type?.["@type"] !== `${TYPE_PREFIX}RegenerationTraitBoostDTO`) {
      continue;
    }
    const resource = type.resource_definition_id ?? "";
    const entry = wonderBoosts.get(resource) ?? {
      limit: [],
      pace: [],
      wonder: id.replace("wonder.Wonder_", ""),
    };
    const byLevel = (boost?.modifier?.values ?? [])
      .toSorted((left, right) => Number(left.when) - Number(right.when))
      .map(({ then }) => then?.modifier ?? 0);
    entry[type.modifier === PACE_MODIFIER ? "pace" : "limit"] = byLevel;
    wonderBoosts.set(resource, entry);
  }
}

const isLeftOut = (id: string): boolean =>
  LEFT_OUT.has(id) || HERO_FRAGMENT.test(id);

const groupOf = (
  id: string,
  { cities = [], resource_type: type = "" }: RawResource
): ResourceGroup => {
  const isAllied = cities.length > 0 && !cities.includes(CAPITAL);
  // Most of what refills and is new belongs to an event.
  return (
    GROUP_BY_ID[id] ?? GROUP_BY_TYPE[type] ?? (isAllied ? "allied" : "events")
  );
};

const nameOf = (id: string, traits: readonly RawTrait[]): string => {
  const names = loca[`Base.Resources.${id}_Name`];
  const building = traits.find(
    (trait) => trait.building !== undefined
  )?.building;
  const buildingName =
    loca[
      `Base.Buildings.${building?.replace("building.", "") ?? ""}_Name`
    ]?.[0];
  return (
    NAMES[id] ??
    names?.[1] ??
    names?.[0] ??
    (buildingName === undefined ? id : `${buildingName} pieces`)
  );
};

const limitOf = (
  traits: readonly RawTrait[]
): Omit<LimitedResource, "group" | "id" | "name" | "wonderBoost"> | null => {
  const find = (type: string): RawTrait | undefined =>
    traits.find((trait) => trait["@type"] === `${TYPE_PREFIX}${type}`);
  const refilling = find("GameRegeneratingTraitDTO");
  if (refilling !== undefined) {
    return {
      kind: "refill",
      limit: Number(refilling.max),
      refill: {
        amount: refilling.amount_per_unit ?? 1,
        everyMs:
          Number(refilling.duration?.replace("s", "") ?? 0) * MS_PER_SECOND,
      },
    };
  }
  const daily = find("CronRegeneratingTraitDTO");
  if (daily !== undefined) {
    return {
      kind: "daily",
      limit: Number(daily.max),
      refill: { amount: daily.amount_per_unit ?? 1, everyMs: DAY_MS },
    };
  }
  const storage = find("StorageCapTraitDTO");
  if (storage !== undefined) {
    return {
      kind: "storage",
      limit: Number(storage.base_capacity),
      ...(storage.subscription_benefit !== undefined && {
        subscription: {
          benefit: storage.subscription_benefit.replace(
            "subscription_benefit.",
            ""
          ),
          factor: storage.subscription_capacity_multiplier ?? 1,
        },
      }),
    };
  }
  const cap = find("CappingTraitDTO");
  return cap?.max === undefined
    ? null
    : { kind: "cap", limit: Number(cap.max) };
};

const resources = rawResources
  .flatMap((raw): LimitedResource[] => {
    const id = raw.id.replace(RESOURCE_PREFIX, "");
    const limit = limitOf(raw.traits);
    if (limit === null || isLeftOut(id)) {
      return [];
    }
    const wonderBoost = wonderBoosts.get(raw.id);
    return [
      {
        group: groupOf(id, raw),
        id,
        ...limit,
        name: nameOf(id, raw.traits),
        ...(wonderBoost !== undefined && { wonderBoost }),
      },
    ];
  })
  .toSorted(
    (left, right) =>
      GROUP_ORDER.indexOf(left.group) - GROUP_ORDER.indexOf(right.group) ||
      left.name.localeCompare(right.name)
  );

const data: ResourceData = { resources };
const outFile = await writeData("resources", data);

process.stdout.write(
  `resources: ${resources.length} with a limit -> ${outFile}\n`
);
