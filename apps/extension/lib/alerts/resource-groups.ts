import type { ResourceGroup } from "@hoh-tools/gamedata/resources";

/** What the lists call each group of resources. */
export const RESOURCE_GROUP_LABELS: Readonly<Record<ResourceGroup, string>> = {
  allied: "Allied Cultures",
  buildings: "Special Buildings",
  events: "Events",
  historic: "Historic Battles",
  hunt: "Treasure Hunt",
  pvp: "PvP",
  resources: "Resources",
  stamina: "Stamina",
};
