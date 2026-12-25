import { heroFromDto, itemFromDto } from "./model.ts";
import type {
  EquipmentDtoLike,
  HeroDtoLike,
  OwnedHero,
  OwnedItem,
} from "./model.ts";

/** Equipment and heroes on one server, kept current by applying the game's pushes in order. */
export interface EquipmentSnapshot {
  /** When the last full list (startup) was read. */
  capturedAt: number;
  heroes: Record<string, OwnedHero>;
  items: Record<string, OwnedItem>;
  /** Ids of the items locked in the game, sorted; absent until the game has listed them. */
  locked?: string[];
  /** When anything last changed. */
  updatedAt: number;
}

/** What a game response changes; `@hoh-tools/gamedata/proto/equipment-events` produces these. */
export type EquipmentEventLike =
  | {
      heroes: readonly HeroDtoLike[];
      items: readonly EquipmentDtoLike[];
      kind: "full";
    }
  | { items: readonly EquipmentDtoLike[]; kind: "items" }
  | { ids: readonly string[]; kind: "removed" }
  | { hero: HeroDtoLike; kind: "hero" }
  | { ids: readonly string[]; kind: "locks" }
  | { id: string; kind: "lock"; locked: boolean };

const byId = <T extends { id: string }>(
  values: readonly T[]
): Record<string, T> =>
  Object.fromEntries(values.map((value) => [value.id, value]));

const sameJson = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const withLocked = (
  snapshot: EquipmentSnapshot,
  ids: Iterable<string>,
  now: number
): EquipmentSnapshot => {
  const locked = [...new Set(ids)].toSorted();
  return sameJson(snapshot.locked, locked)
    ? snapshot
    : { ...snapshot, locked, updatedAt: now };
};

const applyOne = (
  snapshot: EquipmentSnapshot,
  event: EquipmentEventLike,
  now: number
): EquipmentSnapshot => {
  switch (event.kind) {
    case "full": {
      return {
        capturedAt: now,
        heroes: byId(event.heroes.map(heroFromDto)),
        items: byId(event.items.map(itemFromDto)),
        locked: snapshot.locked,
        updatedAt: now,
      };
    }
    case "items": {
      const changed = event.items
        .map(itemFromDto)
        .filter((item) => !sameJson(snapshot.items[item.id], item));
      if (changed.length === 0) {
        return snapshot;
      }
      return {
        ...snapshot,
        items: { ...snapshot.items, ...byId(changed) },
        updatedAt: now,
      };
    }
    case "removed": {
      const gone = event.ids.filter((id) => Object.hasOwn(snapshot.items, id));
      if (gone.length === 0) {
        return snapshot;
      }
      const removed = new Set(gone);
      const items = Object.fromEntries(
        Object.entries(snapshot.items).filter(([id]) => !removed.has(id))
      );
      return { ...snapshot, items, updatedAt: now };
    }
    case "hero": {
      const hero = heroFromDto(event.hero);
      if (sameJson(snapshot.heroes[hero.id], hero)) {
        return snapshot;
      }
      return {
        ...snapshot,
        heroes: { ...snapshot.heroes, [hero.id]: hero },
        updatedAt: now,
      };
    }
    case "locks": {
      return withLocked(snapshot, event.ids, now);
    }
    case "lock": {
      // Without the full list, one lock would pass for the only one.
      if (snapshot.locked === undefined) {
        return snapshot;
      }
      const others = snapshot.locked.filter((id) => id !== event.id);
      return withLocked(
        snapshot,
        event.locked ? [...others, event.id] : others,
        now
      );
    }
    default: {
      return snapshot;
    }
  }
};

/**
 * Applies a response's events; the same object when nothing changed. Partial updates before
 * the first full list are dropped.
 */
export const applyEquipmentEvents = (
  snapshot: EquipmentSnapshot | undefined,
  events: readonly EquipmentEventLike[],
  now: number
): EquipmentSnapshot | undefined => {
  let current = snapshot;
  for (const event of events) {
    if (current === undefined) {
      if (event.kind === "full") {
        current = applyOne(
          { capturedAt: now, heroes: {}, items: {}, updatedAt: now },
          event,
          now
        );
      }
      continue;
    }
    current = applyOne(current, event, now);
  }
  return current;
};
