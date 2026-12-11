import { applyEquipmentEvents } from "@hoh-tools/equipment/snapshot";
import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import { readEquipmentEvents } from "@hoh-tools/protobufs/equipment-events";
import { StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

/** Equipment and heroes per server ("zz1"), as the Equipment advisor reads them. */
export type StoredEquipment = Record<string, EquipmentSnapshot>;

export const GAME_EQUIPMENT_KEY =
  `local:${StorageKey.EQUIPMENT_SNAPSHOTS}` as const;

/** What storage holds, or an empty record when it holds something else. */
export const asStoredEquipment = (value: unknown): StoredEquipment =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as StoredEquipment)
    : {};

const update = async (
  previous: Promise<void>,
  server: string,
  events: ReturnType<typeof readEquipmentEvents>
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous update failed on its own; this one goes ahead.
  }
  const stored = asStoredEquipment(await storage.getItem(GAME_EQUIPMENT_KEY));
  const current = stored[server];
  const next = applyEquipmentEvents(current, events, Date.now());
  if (next === undefined || next === current) {
    return;
  }
  await storage.setItem(GAME_EQUIPMENT_KEY, { ...stored, [server]: next });
};

// Game calls arrive in bursts (batches, loadouts); updates are chained so none is lost.
let pending: Promise<void> = Promise.resolve();

/**
 * Keeps the stored equipment current from a captured game response: startup replaces it, and
 * every other call's equipment pushes (equip, sell, level up…) update it. Runs in the background.
 */
export const saveEquipment = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const events = readEquipmentEvents(parsed.data.response);
  if (events.length === 0) {
    return;
  }
  const write = update(pending, parsed.data.server, events);
  pending = write;
  await write;
};
