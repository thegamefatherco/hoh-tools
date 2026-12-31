import { buildingById, cityById, limitOf } from "@hoh-tools/city-layout/data";
import type { RawBuilding } from "@hoh-tools/city-layout/data";
import type {
  Pin,
  CitySetup,
  InventoryRow,
  Options,
  SavedState,
  StoredResult,
  ViewOptions,
} from "@hoh-tools/city-layout/setup";
import {
  citySetupOf,
  defaultState,
  inventorySignature,
  limitUsed,
  setupFingerprint,
} from "@hoh-tools/city-layout/setup";

export type Action =
  | { state: SavedState; type: "replace" }
  | { city: string; type: "city" }
  | { type: "update-city"; update: (setup: CitySetup) => CitySetup }
  | { city: string; result: StoredResult; type: "result" }
  | { options: Partial<Options>; type: "options" }
  | { type: "view"; view: Partial<ViewOptions> }
  | { city: string; setup: CitySetup; type: "apply-preset" }
  /** Replaces a city's setup with the one read from the game; the selected city stays. */
  | { city: string; setup: CitySetup; type: "import-game" }
  | { type: "reset-city" }
  | { type: "reset-all" };

const withCity = (
  state: SavedState,
  city: string,
  update: (setup: CitySetup) => CitySetup
): SavedState => ({
  ...state,
  cities: { ...state.cities, [city]: update(citySetupOf(state, city)) },
});

export const reduce = (state: SavedState, action: Action): SavedState => {
  switch (action.type) {
    case "replace": {
      return action.state;
    }
    case "city": {
      return cityById(action.city) ? { ...state, city: action.city } : state;
    }
    case "update-city": {
      return withCity(state, state.city, action.update);
    }
    case "result": {
      return withCity(state, action.city, (setup) => ({
        ...setup,
        result: action.result,
      }));
    }
    case "options": {
      return { ...state, opts: { ...state.opts, ...action.options } };
    }
    case "view": {
      return { ...state, view: { ...state.view, ...action.view } };
    }
    case "apply-preset": {
      if (!cityById(action.city)) {
        return state;
      }
      // The game capture the player already saw stays seen, and the preset differs from it.
      const { imported, synced } = citySetupOf(state, action.city);
      return {
        ...state,
        cities: {
          ...state.cities,
          [action.city]: {
            ...structuredClone(action.setup),
            imported,
            synced,
          },
        },
        city: action.city,
      };
    }
    case "import-game": {
      return cityById(action.city)
        ? withCity(state, action.city, () => action.setup)
        : state;
    }
    case "reset-city": {
      const cities = Object.fromEntries(
        Object.entries(state.cities).filter(([city]) => city !== state.city)
      );
      return { ...state, cities };
    }
    case "reset-all": {
      return { ...defaultState(), city: state.city };
    }
    default: {
      return state;
    }
  }
};

// City-setup updates. Each returns a function for the "update-city" action.

/** Marks a game capture as seen, so its banner goes away until a newer one arrives. */
export const markImported =
  (capturedAt: number) =>
  (setup: CitySetup): CitySetup => ({ ...setup, imported: capturedAt });

/** Marks the city as matching a game capture: from here on, changes are the player's own. */
export const markSynced =
  (capturedAt: number) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    imported: capturedAt,
    synced: setupFingerprint(setup),
  });

/** A setup the player loaded counts as their own work, so the game doesn't overwrite it. */
export const withoutSyncMarks = (state: SavedState): SavedState => ({
  ...state,
  cities: Object.fromEntries(
    Object.entries(state.cities).map(([city, setup]) => [
      city,
      { ...setup, synced: undefined },
    ])
  ),
});

export const setUnlocked =
  (unlocked: readonly string[]) =>
  (setup: CitySetup): CitySetup => ({ ...setup, unlocked: [...unlocked] });

export const setExpansion =
  (key: string, isUnlocked: boolean) =>
  (setup: CitySetup): CitySetup => {
    const has = setup.unlocked.includes(key);
    if (has === isUnlocked) {
      return setup;
    }
    return {
      ...setup,
      unlocked: isUnlocked
        ? [...setup.unlocked, key]
        : setup.unlocked.filter((entry) => entry !== key),
    };
  };

export const setInventory =
  (inv: CitySetup["inv"]) =>
  (setup: CitySetup): CitySetup => ({ ...setup, inv });

/** The quantity a row may have under its limit. */
export const allowedQuantity = (
  setup: CitySetup,
  row: number,
  quantity: number
): number => {
  const entry = setup.inv[row];
  const building = entry ? buildingById(entry.id) : undefined;
  const limit = building ? limitOf(building) : null;
  const wanted = Math.max(0, Math.round(quantity));
  if (limit === null) {
    return wanted;
  }
  return Math.min(
    wanted,
    Math.max(0, limit.max - limitUsed(setup.inv, limit.key, row))
  );
};

export const setQuantity =
  (row: number, quantity: number) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    inv: setup.inv.map((entry, index) =>
      index === row
        ? { ...entry, qty: allowedQuantity(setup, row, quantity) }
        : entry
    ),
  });

export const setCultureOverride =
  (row: number, culture: [number, number]) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    inv: setup.inv.map((entry, index) =>
      index === row ? { ...entry, cul: culture } : entry
    ),
  });

export const removeRow =
  (row: number) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    inv: setup.inv.filter((_entry, index) => index !== row),
  });

/** Pins instance `index` of a row at a game position, or unpins it with null. */
export const setPin =
  (row: number, index: number, pin: Pin | null) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    inv: setup.inv.map((entry, rowIndex) => {
      if (rowIndex !== row) {
        return entry;
      }
      const locks = [...(entry.locks ?? [])];
      while (locks.length <= index) {
        locks.push(null);
      }
      locks[index] = pin;
      return { ...entry, locks };
    }),
  });

export interface PinChange {
  /** Instance number within the row. */
  index: number;
  pin: Pin | null;
  row: number;
}

/**
 * One hand edit of the map: the new layout plus the pins it moves, adds or drops, applied
 * together so the layout and the pins never disagree.
 */
export const commitEdit =
  (result: StoredResult, pins: readonly PinChange[] = []) =>
  (setup: CitySetup): CitySetup => {
    let next: CitySetup = { ...setup, result };
    for (const change of pins) {
      next = setPin(change.row, change.index, change.pin)(next);
    }
    return next;
  };

export const unpinAll = (setup: CitySetup): CitySetup => ({
  ...setup,
  inv: setup.inv.map((entry) => ({
    cul: entry.cul,
    id: entry.id,
    qty: entry.qty,
  })),
});

/** Clears every pin of a row. */
export const unpinRow =
  (row: number) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    inv: setup.inv.map((entry, index) =>
      index === row ? { cul: entry.cul, id: entry.id, qty: entry.qty } : entry
    ),
  });

export interface OrderedRow {
  /** Position in `inv`, which actions address. */
  index: number;
  row: InventoryRow;
}

/** Inventory rows in display order; rows missing from `order` follow in inventory order. */
export const orderedRows = (setup: CitySetup): OrderedRow[] => {
  const rank = new Map((setup.order ?? []).map((id, index) => [id, index]));
  const rankOf = (row: InventoryRow): number =>
    rank.get(row.id) ?? Number.MAX_SAFE_INTEGER;
  return setup.inv
    .map((row, index) => ({ index, row }))
    .toSorted(
      (left, right) =>
        rankOf(left.row) - rankOf(right.row) || left.index - right.index
    );
};

/** Moves a row to another row's place in the display order; the inventory itself is untouched. */
export const reorderRows =
  (fromId: string, toId: string) =>
  (setup: CitySetup): CitySetup => {
    const ids = orderedRows(setup).map(({ row }) => row.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from === -1 || to === -1 || from === to) {
      return setup;
    }
    ids.splice(from, 1);
    ids.splice(to, 0, fromId);
    return { ...setup, order: ids };
  };

const sameFootprint = (left: RawBuilding, right: RawBuilding): boolean =>
  left.w === right.w &&
  left.h === right.h &&
  (left.wa ?? 0) === (right.wa ?? 0);

const withoutEmptyLocks = (
  row: InventoryRow,
  locks: InventoryRow["locks"]
): InventoryRow =>
  locks?.some(Boolean) ? { ...row, locks } : { ...row, locks: undefined };

/** Pads a row's locks to its quantity so more locks can follow in order. */
const paddedLocks = (row: InventoryRow): (Pin | null)[] =>
  Array.from(
    { length: row.qty },
    (_value, index) => row.locks?.[index] ?? null
  );

export interface LevelChange {
  notice: string | null;
  setup: CitySetup;
}

/**
 * Swaps a row's building for another level. Same footprint keeps pins and the map; a level
 * already in the inventory absorbs the row.
 */
export const changeLevel = (
  setup: CitySetup,
  row: number,
  newId: string
): LevelChange => {
  const entry = setup.inv[row];
  const from = entry ? buildingById(entry.id) : undefined;
  const to = buildingById(newId);
  if (!entry || !from || !to || entry.id === newId) {
    return { notice: null, setup };
  }
  const keepsPins = sameFootprint(from, to);
  const droppedPins = !keepsPins && Boolean(entry.locks?.some(Boolean));
  const replaced = withoutEmptyLocks(
    { cul: to.cu === "dyn" ? entry.cul : undefined, id: newId, qty: entry.qty },
    keepsPins ? entry.locks : undefined
  );
  const existing = setup.inv.findIndex((other) => other.id === newId);
  const notices: string[] = [];
  if (droppedPins) {
    notices.push("Pins dropped: the new level has a different footprint.");
  }

  if (existing === -1) {
    const inv = setup.inv.map((other, index) =>
      index === row ? replaced : other
    );
    const isLayoutKept =
      keepsPins && setup.result?.sig === inventorySignature(setup.inv);
    return {
      notice: notices.join(" ") || null,
      setup: {
        ...setup,
        inv,
        order: setup.order?.map((id) => (id === entry.id ? newId : id)),
        result:
          isLayoutKept && setup.result
            ? { ...setup.result, sig: inventorySignature(inv) }
            : setup.result,
      },
    };
  }

  const target = setup.inv[existing];
  const merged = withoutEmptyLocks({ ...target, qty: target.qty + entry.qty }, [
    ...paddedLocks(target),
    ...paddedLocks(replaced),
  ]);
  const inv = setup.inv
    .map((other, index) => (index === existing ? merged : other))
    .filter((_other, index) => index !== row);
  const mergedIndex = existing > row ? existing - 1 : existing;
  const capped = { ...setup, inv };
  inv[mergedIndex] = {
    ...merged,
    qty: allowedQuantity(capped, mergedIndex, merged.qty),
  };
  notices.push("Merged into the row that already has that level.");
  return {
    notice: notices.join(" "),
    setup: {
      ...capped,
      order: setup.order?.filter((id) => id !== entry.id),
    },
  };
};

export const setWeight =
  (category: string, weight: number) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    weights: { ...setup.weights, [category]: Math.max(0, weight) },
  });
