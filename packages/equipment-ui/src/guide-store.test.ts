import { describe, expect, test } from "bun:test";

import { createGuide } from "@hoh-tools/equipment/guides";
import type { BuildGuide } from "@hoh-tools/equipment/guides";

import { createGuideStore, GUIDES_KEY } from "./guide-store.ts";
import type { GuideStore } from "./guide-store.ts";

const HERO = "WilliamTell";

const memoryStorage = (initial: string | null = null) => {
  const memory = { isFull: false, text: initial, writes: 0 };
  return {
    memory,
    storage: {
      getItem: (key: string) => (key === GUIDES_KEY ? memory.text : null),
      setItem: (_key: string, text: string) => {
        if (memory.isFull) {
          throw new Error("QuotaExceededError");
        }
        memory.text = text;
        memory.writes += 1;
      },
    },
  };
};

const add = (store: GuideStore, guide: BuildGuide): void => {
  store.update((guides) => [...guides, guide]);
};

const rename = (store: GuideStore, id: string, name: string): void => {
  store.update((guides) =>
    guides.map((guide) => (guide.id === id ? { ...guide, name } : guide))
  );
};

const names = (store: GuideStore): string[] =>
  store.getState().guides.map(({ name }) => name);

describe("guide store", () => {
  test("loading writes nothing, whatever is saved", () => {
    const { memory, storage } = memoryStorage("{ damaged");
    expect(createGuideStore(() => storage).getState().guides).toEqual([]);
    expect(memory).toEqual({ isFull: false, text: "{ damaged", writes: 0 });
  });

  test("changes from two pages both survive", () => {
    const { storage } = memoryStorage();
    const panel = createGuideStore(() => storage);
    const first = createGuide(HERO);
    const second = createGuide(HERO);
    add(panel, first);
    add(panel, second);
    const tab = createGuideStore(() => storage);

    rename(panel, first.id, "From the panel");
    // The tab hasn't heard of the panel's change yet.
    rename(tab, second.id, "From the tab");

    expect(names(tab)).toEqual(["From the panel", "From the tab"]);
    panel.reload();
    expect(names(panel)).toEqual(["From the panel", "From the tab"]);
  });

  test("a failed save is reported, and nothing typed is lost", () => {
    const { memory, storage } = memoryStorage();
    const store = createGuideStore(() => storage);
    const guide = createGuide(HERO);
    add(store, guide);
    memory.isFull = true;
    rename(store, guide.id, "Unsaved");
    store.reload();
    expect(store.getState().saveFailed).toBe(true);
    expect(names(store)).toEqual(["Unsaved"]);

    memory.isFull = false;
    add(store, createGuide(HERO));
    expect(store.getState().saveFailed).toBe(false);
    expect(names(createGuideStore(() => storage))).toEqual(["Unsaved", ""]);
  });

  test("works for the session where storage is blocked", () => {
    const store = createGuideStore(() => {
      throw new Error("SecurityError");
    });
    add(store, createGuide(HERO));
    add(store, createGuide(HERO));
    expect(store.getState().guides).toHaveLength(2);
    expect(store.getState().saveFailed).toBe(true);
  });

  test("tells its listeners until they leave", () => {
    const { storage } = memoryStorage();
    const store = createGuideStore(() => storage);
    let calls = 0;
    const leave = store.subscribe(() => {
      calls += 1;
    });
    add(store, createGuide(HERO));
    leave();
    add(store, createGuide(HERO));
    expect(calls).toBe(1);
  });
});
