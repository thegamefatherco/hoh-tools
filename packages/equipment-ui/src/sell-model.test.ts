import { describe, expect, test } from "bun:test";

import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";

import {
  sellBlocker,
  sellCandidates,
  stillSellable,
  summarizeSale,
} from "./sell-model.ts";

const entry = (
  id: string,
  item: Partial<OwnedItem> = {},
  patch: Partial<ItemReview> = {}
): ItemReview => ({
  bestHeroId: null,
  fit: 0,
  item: {
    heroId: null,
    id,
    level: 1,
    main: "Attack",
    rarity: 3,
    set: "Maori",
    slot: "Hat",
    subs: [],
    ...item,
  },
  reasons: [],
  sellEmbers: 30,
  thumbsUp: false,
  verdict: "sell",
  worthLevelling: null,
  ...patch,
});

const reviewOf = (items: ItemReview[]): InventoryReview => ({
  builds: { Menes: [] },
  cap: 1000,
  count: items.length,
  items,
  overCap: 0,
  sellCount: 0,
  sellEmbers: 0,
});

describe("sellBlocker", () => {
  test("blocks while the locked items or the heroes are unknown", () => {
    const review = reviewOf([]);
    expect(sellBlocker(review)).not.toBeNull();
    expect(sellBlocker({ ...review, builds: {} }, [])).not.toBeNull();
    expect(sellBlocker(review, [])).toBeNull();
  });
});

describe("sellCandidates", () => {
  test("only free, unlocked sell verdicts, worst fit first", () => {
    const candidates = sellCandidates(
      reviewOf([
        entry("good", {}, { fit: 0.5 }),
        entry("bad", {}, { fit: 0.1 }),
        entry("kept", {}, { verdict: "keeper" }),
        entry("worn", { heroId: "Menes" }),
        entry("locked", {}, { reasons: ["locked"] }),
      ])
    );
    expect(candidates.map(({ item }) => item.id)).toEqual(["bad", "good"]);
  });
});

describe("stillSellable", () => {
  test("drops chosen items that are no longer candidates", () => {
    const left = stillSellable(new Set(["a", "gone"]), [
      entry("a"),
      entry("b"),
    ]);
    expect(left.map(({ item }) => item.id)).toEqual(["a"]);
  });
});

describe("summarizeSale", () => {
  test("adds the embers and counts what deserves a second look", () => {
    expect(
      summarizeSale([
        entry("a", { level: 4 }),
        entry("b", { rarity: 5 }, { sellEmbers: 200 }),
      ])
    ).toEqual({ embers: 230, legendary: 1, levelled: 1 });
  });
});
