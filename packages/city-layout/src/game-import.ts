import type { RawBuilding, RawCity } from "@hoh-tools/gamedata/city-layout";

import { AUTO_TYPES, buildingById, cityById } from "./data.ts";
import { inventorySignature } from "./setup.ts";
import type { CitySetup, InventoryRow, Pin } from "./setup.ts";

/** Turns a `/game/startup` city into a city setup: buildings, expansions and layout. */

/** A placed building. `x`/`y` are the min corner; `rot` 1 swaps width and height. */
export interface GameBuilding {
  id: string;
  /** The building's own id in the game; absent in cities stored by older versions. */
  key?: string;
  rot: number;
  x: number;
  y: number;
}

export interface GameCity {
  buildings: readonly GameBuilding[];
  cityId: string;
  /** Unlocked expansion keys ("Capital_12"). */
  expansions: readonly string[];
}

/** A game city as the extension stored it, with the time it was captured (ms since epoch). */
export interface CapturedGameCity extends GameCity {
  capturedAt: number;
  /** The player's own id for the city; absent in cities stored by older versions. */
  gameId?: string;
  /** When the game last sent the whole city; `capturedAt` also counts later changes. */
  loadedAt?: number;
}

export interface GameImport {
  /** Buildings with dynamic culture and no culture values yet: the player has to enter them. */
  needsCulture: string[];
  /** Buildings put on the map. */
  placed: number;
  setup: CitySetup;
  /** Building ids the game data doesn't know (a newer game version); left out. */
  unknown: string[];
}

const positionKey = (x: number, y: number): string => `${x},${y}`;

/** Fixed buildings of the unlocked expansions, by position. */
const fixedRewards = (
  city: RawCity,
  unlocked: ReadonlySet<string>
): Map<string, RawBuilding> => {
  const rewards = new Map<string, RawBuilding>();
  for (const expansion of city.exp) {
    const reward = expansion.r;
    const building = reward ? buildingById(reward[0]) : undefined;
    if (reward && building && unlocked.has(expansion.n)) {
      rewards.set(positionKey(reward[1], reward[2]), building);
    }
  }
  return rewards;
};

/** An expansion placed it (possibly upgraded since): the optimizer already has it as fixed. */
const isExpansionBuilding = (
  building: RawBuilding,
  placed: GameBuilding,
  rewards: ReadonlyMap<string, RawBuilding>
): boolean => {
  if (AUTO_TYPES.has(building.t)) {
    return true;
  }
  const reward = rewards.get(positionKey(placed.x, placed.y));
  return (
    reward !== undefined &&
    (reward.t === building.t ||
      (reward.w === building.w && reward.h === building.h))
  );
};

interface RowDraft {
  building: RawBuilding;
  instances: GameBuilding[];
}

const toRow = (
  draft: RowDraft,
  previous: InventoryRow | undefined
): InventoryRow => {
  const { building, instances } = draft;
  const row: InventoryRow = { id: building.id, qty: instances.length };
  // Immovable buildings stay where the game has them.
  if (building.im === 1) {
    row.locks = instances.map((placed): Pin => [
      placed.x,
      placed.y,
      placed.rot,
    ]);
  }
  if (previous?.cul !== undefined) {
    row.cul = previous.cul;
  }
  return row;
};

/** The city setup for a game city, keeping the player's weights, row order and culture values. */
export const importGameCity = (
  game: GameCity,
  previous: CitySetup
): GameImport | null => {
  const city = cityById(game.cityId);
  if (city === undefined) {
    return null;
  }
  const known = new Set(city.exp.map((expansion) => expansion.n));
  const initial = new Set(city.init);
  const unlocked = [
    ...new Set(
      game.expansions.filter((key) => known.has(key) && !initial.has(key))
    ),
  ];
  const rewards = fixedRewards(city, new Set([...initial, ...unlocked]));

  const drafts = new Map<string, RowDraft>();
  const unknown = new Set<string>();
  for (const placed of game.buildings) {
    const building = buildingById(placed.id);
    if (building === undefined) {
      unknown.add(placed.id);
    } else if (!isExpansionBuilding(building, placed, rewards)) {
      const draft = drafts.get(building.id) ?? { building, instances: [] };
      draft.instances.push(placed);
      drafts.set(building.id, draft);
    }
  }

  const previousRows = new Map(previous.inv.map((row) => [row.id, row]));
  const rows = [...drafts.values()];
  const inv = rows.map((draft) =>
    toRow(draft, previousRows.get(draft.building.id))
  );
  const instances = rows.flatMap((draft) => draft.instances);
  const needsCulture = inv
    .filter(
      (row) => row.cul === undefined && buildingById(row.id)?.cu === "dyn"
    )
    .map((row) => row.id);

  const setup: CitySetup = {
    ...previous,
    inv,
    result: {
      placed: instances.map(() => 1),
      px: instances.map((placed) => placed.x),
      py: instances.map((placed) => placed.y),
      rot: instances.map((placed) => placed.rot),
      sig: inventorySignature(inv),
    },
    unlocked,
  };
  return {
    needsCulture,
    placed: instances.length,
    setup,
    unknown: [...unknown],
  };
};
