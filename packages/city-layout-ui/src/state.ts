import { buildingById, cityById, limitOf } from "@hoh-tools/city-layout/data";
import type {
  Pin,
  CitySetup,
  Options,
  SavedState,
  StoredResult,
  ViewOptions,
} from "@hoh-tools/city-layout/setup";
import {
  citySetupOf,
  defaultState,
  limitUsed,
} from "@hoh-tools/city-layout/setup";

export type Action =
  | { state: SavedState; type: "replace" }
  | { city: string; type: "city" }
  | { type: "update-city"; update: (setup: CitySetup) => CitySetup }
  | { city: string; result: StoredResult; type: "result" }
  | { options: Partial<Options>; type: "options" }
  | { type: "view"; view: Partial<ViewOptions> }
  | { city: string; setup: CitySetup; type: "apply-preset" }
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
      return {
        ...state,
        cities: {
          ...state.cities,
          [action.city]: structuredClone(action.setup),
        },
        city: action.city,
      };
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

export const unpinAll = (setup: CitySetup): CitySetup => ({
  ...setup,
  inv: setup.inv.map((entry) => ({
    cul: entry.cul,
    id: entry.id,
    qty: entry.qty,
  })),
});

export const setWeight =
  (category: string, weight: number) =>
  (setup: CitySetup): CitySetup => ({
    ...setup,
    weights: { ...setup.weights, [category]: Math.max(0, weight) },
  });
