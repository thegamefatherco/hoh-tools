/**
 * The player's builds in `localStorage`. Every change starts from what is saved now, so the side
 * panel and a full tab can be used together without undoing each other.
 */
import { parseGuides, serializeGuides } from "@hoh-tools/equipment/guides";
import type { BuildGuide, SavedGuides } from "@hoh-tools/equipment/guides";

export const GUIDES_KEY = "hoh-tools.hero-builds";

export interface GuideState {
  guides: readonly BuildGuide[];
  /** The last change couldn't be saved and is only kept until the page closes. */
  saveFailed: boolean;
}

export type GuidesChange = (guides: readonly BuildGuide[]) => BuildGuide[];

export interface GuideStore {
  getState: () => GuideState;
  /** Call when another page saved. */
  reload: () => void;
  subscribe: (listener: () => void) => () => void;
  update: (change: GuidesChange) => void;
}

type GuideStorage = Pick<Storage, "getItem" | "setItem">;

/** `getStorage` may throw, as reading `localStorage` does where it is blocked. */
export const createGuideStore = (
  getStorage: () => GuideStorage
): GuideStore => {
  const listeners = new Set<() => void>();

  const read = (): SavedGuides => {
    try {
      return parseGuides(getStorage().getItem(GUIDES_KEY));
    } catch {
      return { guides: [], unread: [] };
    }
  };

  const write = (saved: SavedGuides): boolean => {
    try {
      getStorage().setItem(GUIDES_KEY, serializeGuides(saved));
      return true;
    } catch {
      return false;
    }
  };

  let held = read();
  let state: GuideState = { guides: held.guides, saveFailed: false };

  const show = (saved: SavedGuides, saveFailed: boolean): void => {
    held = saved;
    state = { guides: saved.guides, saveFailed };
    for (const listener of listeners) {
      listener();
    }
  };

  return {
    getState: () => state,
    reload: () => {
      // Changes that couldn't be saved exist only here: don't replace them.
      if (!state.saveFailed) {
        show(read(), false);
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update: (change) => {
      const base = state.saveFailed ? held : read();
      const next = { ...base, guides: change(base.guides) };
      show(next, !write(next));
    },
  };
};
