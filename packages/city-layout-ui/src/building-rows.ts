/** The list of added buildings as rows, and what they can be filtered and sorted by. */
import { buildingById, hasCulture } from "@hoh-tools/city-layout/data";
import type { RawBuilding } from "@hoh-tools/city-layout/data";
import { matchesQuery } from "@hoh-tools/city-layout/query";
import type { ParsedQuery } from "@hoh-tools/city-layout/query";
import type { CitySetup, InventoryRow } from "@hoh-tools/city-layout/setup";

import { orderedRows } from "./state";

export interface BuildingRow {
  building: RawBuilding;
  /** Its place in the inventory, whatever the list's order: edits go by it. */
  index: number;
  /** How many of them are pinned on the map. */
  pinned: number;
  row: InventoryRow;
}

const pinnedCount = (row: InventoryRow): number =>
  (row.locks ?? []).slice(0, row.qty).filter(Boolean).length;

/** The buildings the typed filter lets through, in the player's own order. */
export const buildingRows = (
  setup: CitySetup,
  query: ParsedQuery
): BuildingRow[] =>
  orderedRows(setup).flatMap(({ index, row }) => {
    const building = buildingById(row.id);
    const pinned = pinnedCount(row);
    return building !== undefined && matchesQuery(query, building, { pinned })
      ? [{ building, index, pinned, row }]
      : [];
  });

/** An option can't have an empty value. */
export const NO_AGE = "none";

const yesNo = (value: boolean): string => (value ? "yes" : "no");

/** Either way round: a 3×4 building is also 4×3. */
const sizeOf = ({ h: height, w: width }: RawBuilding): string =>
  `${Math.min(width, height)}×${Math.max(width, height)}`;

/** The values buildings can be filtered by, by column id. */
export const BUILDING_VALUES = {
  age: ({ building }: BuildingRow): string => building.a || NO_AGE,
  culture: ({ building }: BuildingRow): string => yesNo(hasCulture(building)),
  pinned: ({ pinned }: BuildingRow): string => yesNo(pinned > 0),
  size: ({ building }: BuildingRow): string => sizeOf(building),
  type: ({ building }: BuildingRow): string => building.t,
  water: ({ building }: BuildingRow): string => yesNo(building.wa === 1),
} as const;
