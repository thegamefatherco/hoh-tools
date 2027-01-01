import type { BuildGuide } from "@hoh-tools/equipment/guides";
import { useCallback, useSyncExternalStore } from "react";

import { createGuideStore, GUIDES_KEY } from "./guide-store.ts";
import type { GuideState, GuideStore } from "./guide-store.ts";

export type GuideChange = (guide: BuildGuide) => BuildGuide;

let sharedStore: GuideStore | undefined;

const store = (): GuideStore => {
  sharedStore ??= createGuideStore(() => localStorage);
  return sharedStore;
};

const subscribe = (listener: () => void): (() => void) => {
  const unsubscribe = store().subscribe(listener);
  const onStorage = (event: StorageEvent): void => {
    // The key is null when all of the storage was cleared.
    if (event.key === GUIDES_KEY || event.key === null) {
      store().reload();
    }
  };
  addEventListener("storage", onStorage);
  return () => {
    removeEventListener("storage", onStorage);
    unsubscribe();
  };
};

const getState = (): GuideState => store().getState();

export interface Guides extends GuideState {
  add: (guides: readonly BuildGuide[]) => void;
  /** Changes one build, starting from how it is saved now. */
  change: (id: string, change: GuideChange) => void;
  remove: (id: string) => void;
}

/** The player's builds. Client-only: it reads local storage. */
export const useGuides = (): Guides => {
  const state = useSyncExternalStore(subscribe, getState);

  const add = useCallback((guides: readonly BuildGuide[]): void => {
    store().update((current) => [...current, ...guides]);
  }, []);
  const change = useCallback((id: string, apply: GuideChange): void => {
    store().update((current) =>
      current.map((guide) =>
        guide.id === id ? { ...apply(guide), updatedAt: Date.now() } : guide
      )
    );
  }, []);
  const remove = useCallback((id: string): void => {
    store().update((current) => current.filter((guide) => guide.id !== id));
  }, []);

  return { ...state, add, change, remove };
};
