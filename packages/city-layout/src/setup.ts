// oxlint-disable promise/prefer-await-to-then -- zod's `.catch()` is a schema fallback value, not a promise
import { z } from "zod";

import { buildingById, cityById, DEFAULT_CITY, limitOf } from "./data.ts";

/**
 * The saved setup (§8 of the spec): the same JSON the reference autosaves and exchanges via
 * Save / load, so setups move between the tools. Coordinates are game coordinates.
 */

/** [gameX, gameY, rot] */
const pinSchema = z.tuple([z.number(), z.number(), z.number()]);

const rowSchema = z.object({
  /** Culture override [range, points]. */
  cul: z.tuple([z.number(), z.number()]).optional(),
  id: z.string(),
  locks: z.array(pinSchema.nullable()).optional(),
  qty: z.number(),
});

const resultSchema = z.object({
  placed: z.array(z.number()),
  px: z.array(z.number()),
  py: z.array(z.number()),
  rot: z.array(z.number()),
  /** Item building ids in expansion order joined by "|". */
  sig: z.string(),
});

/** A setup that no game capture has touched. */
const NOT_IMPORTED: number | undefined = undefined;
const NOT_SYNCED: string | undefined = undefined;

export const citySetupSchema = z.object({
  /** `capturedAt` of the game capture last imported or dismissed (extension only). */
  imported: z.number().optional().catch(NOT_IMPORTED),
  inv: z.array(rowSchema).catch([]),
  /** Display order of the inventory rows by building id; cosmetic, the engine ignores it. */
  order: z.array(z.string()).optional().catch([]),
  result: resultSchema.nullable().catch(null),
  /** `setupFingerprint` when the city last matched the game (extension only). */
  synced: z.string().optional().catch(NOT_SYNCED),
  unlocked: z.array(z.string()).catch([]),
  weights: z.record(z.string(), z.number()).catch({}),
});

export const SEARCH_SECONDS = [10, 20, 45, 90, 180] as const;
const DEFAULT_SECONDS = 20;

/** How hard the search works the machine: fewer workers and rest pauses run cooler. */
export const INTENSITIES = ["max", "balanced", "light", "minimal"] as const;
/** Where the search runs; "gpu" is experimental and falls back to the CPU. */
export const BACKENDS = ["cpu", "gpu"] as const;

const optionsSchema = z.object({
  areaRule: z.enum(["overlap", "inside"]).catch("overlap"),
  backend: z.enum(BACKENDS).catch("cpu"),
  intensity: z.enum(INTENSITIES).catch("balanced"),
  model: z.enum(["tiered", "linear"]).catch("tiered"),
  rotate: z.union([z.literal(0), z.literal(1)]).catch(0),
  seconds: z
    .number()
    .refine((seconds) =>
      (SEARCH_SECONDS as readonly number[]).includes(seconds)
    )
    .catch(DEFAULT_SECONDS),
});

const viewSchema = z.object({
  iso: z.boolean().catch(false),
  ranges: z.boolean().catch(false),
});

const DEFAULT_OPTIONS = {
  areaRule: "overlap",
  backend: "cpu",
  intensity: "balanced",
  model: "tiered",
  rotate: 0,
  seconds: DEFAULT_SECONDS,
} as const;
const DEFAULT_VIEW = { iso: false, ranges: false } as const;

const stateSchema = z.object({
  cities: z.record(z.string(), citySetupSchema),
  city: z.string().catch(DEFAULT_CITY),
  opts: optionsSchema.catch({ ...DEFAULT_OPTIONS }),
  view: viewSchema.catch({ ...DEFAULT_VIEW }),
});

export type Pin = z.infer<typeof pinSchema>;
export type InventoryRow = z.infer<typeof rowSchema>;
export type StoredResult = z.infer<typeof resultSchema>;
export type CitySetup = z.infer<typeof citySetupSchema>;
export type Options = z.infer<typeof optionsSchema>;
export type ViewOptions = z.infer<typeof viewSchema>;
export type SavedState = z.infer<typeof stateSchema>;

export const emptyCitySetup = (): CitySetup => ({
  inv: [],
  result: null,
  unlocked: [],
  weights: {},
});

export const defaultState = (): SavedState => ({
  cities: {},
  city: DEFAULT_CITY,
  opts: { ...DEFAULT_OPTIONS },
  view: { ...DEFAULT_VIEW },
});

export const describeIssue = (error: z.ZodError): string => {
  const [issue] = error.issues;
  if (issue === undefined) {
    return "invalid setup";
  }
  const where = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
  return `${where}${issue.message}`;
};

export type ParseResult =
  | { ok: true; state: SavedState }
  | { error: string; ok: false };

/** Reads a saved setup. Unknown cities fall back to the Capital. */
export const parseState = (value: unknown): ParseResult => {
  if (typeof value !== "object" || value === null || !("cities" in value)) {
    return { error: 'missing "cities"', ok: false };
  }
  const parsed = stateSchema.safeParse(value);
  if (!parsed.success) {
    return { error: describeIssue(parsed.error), ok: false };
  }
  const state = parsed.data;
  if (cityById(state.city) === undefined) {
    state.city = DEFAULT_CITY;
  }
  return { ok: true, state };
};

export const parseStateText = (text: string): ParseResult => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    };
  }
  return parseState(value);
};

export const serializeState = (state: SavedState): string =>
  JSON.stringify(state);

/** The setup of a city, or an empty one. */
export const citySetupOf = (state: SavedState, cityId: string): CitySetup =>
  state.cities[cityId] ?? emptyCitySetup();

/** Labels of the limits a city's inventory breaks (from an old or hand-edited setup). */
export const limitViolations = (
  inventory: readonly InventoryRow[]
): string[] => {
  const used = new Map<string, number>();
  const violations: string[] = [];
  for (const row of inventory) {
    const building = buildingById(row.id);
    const limit = building ? limitOf(building) : null;
    if (limit !== null) {
      const count = (used.get(limit.key) ?? 0) + row.qty;
      used.set(limit.key, count);
      if (count > limit.max && !violations.includes(limit.label)) {
        violations.push(limit.label);
      }
    }
  }
  return violations;
};

/** How many instances of a limit key the inventory holds, ignoring one row. */
export const limitUsed = (
  inventory: readonly InventoryRow[],
  key: string,
  exceptRow = -1
): number => {
  let count = 0;
  for (const [index, row] of inventory.entries()) {
    const building = buildingById(row.id);
    const limit = building ? limitOf(building) : null;
    if (index !== exceptRow && limit?.key === key) {
      count += row.qty;
    }
  }
  return count;
};

export interface AddOutcome {
  inventory: InventoryRow[];
  /** A notice for the player: replaced, capped or refused because of a limit. */
  notice: string | null;
}

/**
 * Adds buildings to an inventory, applying the limits (§4.7): a different level of a
 * limited building replaces the existing one, and quantities are capped at the limit.
 */
export const addToInventory = (
  inventory: readonly InventoryRow[],
  id: string,
  quantity: number,
  nameOf: (id: string) => string
): AddOutcome => {
  const building = buildingById(id);
  if (building === undefined) {
    return { inventory: [...inventory], notice: null };
  }
  let rows = [...inventory];
  let qty = Math.max(1, Math.floor(quantity));
  let notice: string | null = null;
  const limit = limitOf(building);
  if (limit !== null) {
    const other = rows.find((row) => {
      const otherBuilding = buildingById(row.id);
      return (
        row.id !== id &&
        otherBuilding !== undefined &&
        limitOf(otherBuilding)?.key === limit.key
      );
    });
    if (other !== undefined && limit.max === 1) {
      rows = rows.filter((row) => row !== other);
      notice = `Replaced ${nameOf(other.id)} (limit: 1 ${limit.label} per city).`;
    }
    const room = limit.max - limitUsed(rows, limit.key);
    if (room <= 0) {
      return {
        inventory: rows,
        notice: `Limit reached: ${limit.max} ${limit.label} per city.`,
      };
    }
    if (qty > room) {
      qty = room;
      notice = `Capped at ${limit.max} ${limit.label} per city.`;
    }
  }
  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) {
    rows.push({ id, qty });
  } else {
    rows[index] = { ...rows[index], qty: rows[index].qty + qty };
  }
  return { inventory: rows, notice };
};

/** The result signature an inventory produces (mirrors the engine's item expansion). */
export const inventorySignature = (inv: readonly InventoryRow[]): string =>
  inv
    .flatMap((row) =>
      buildingById(row.id)
        ? Array.from({ length: Math.max(0, Math.trunc(row.qty)) }, () => row.id)
        : []
    )
    .join("|");

export const isEmptySetup = (setup: CitySetup): boolean =>
  setup.inv.length === 0 &&
  setup.unlocked.length === 0 &&
  setup.result === null;

/**
 * What a city is made of, as text: its buildings, pins, expansions and layout, whatever their
 * order. Weights, culture values and row order are left out: an import from the game keeps them.
 */
export const setupFingerprint = (setup: CitySetup): string => {
  const rows = setup.inv.map(({ id, locks, qty }) =>
    [
      id,
      qty,
      ...(locks ?? []).flatMap((pin) => pin?.join(",") ?? []).toSorted(),
    ]
      .join(" ")
      .trim()
  );
  const { result } = setup;
  const ids = result?.sig ? result.sig.split("|") : [];
  const placed = ids.flatMap((id, index) =>
    result?.placed[index]
      ? [
          `${id} ${result.px[index]},${result.py[index]},${result.rot[index] || 0}`,
        ]
      : []
  );
  return [rows, setup.unlocked, placed]
    .map((lines) => lines.toSorted().join("|"))
    .join("\n");
};

/** Whether the player changed the city since it last matched the game. */
export const hasPendingChanges = (setup: CitySetup): boolean =>
  !isEmptySetup(setup) && setupFingerprint(setup) !== setup.synced;
