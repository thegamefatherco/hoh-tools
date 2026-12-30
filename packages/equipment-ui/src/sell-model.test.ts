import { describe, expect, test } from "bun:test";

import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";

import {
  countHidden,
  SELL_SORTERS,
  sellBlocker,
  sellCandidates,
  stillSellable,
  summarizeSale,
  withChosen,
} from "./sell-model.ts";

const entry = (
  id: string,
  item: Partial<OwnedItem> = {},
  patch: Partial<ItemReview> = {}
): ItemReview => ({
  bestHeroId: null,
  bestHeroPlan: null,
  betterOwned: 0,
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
  value: 0,
  verdict: "sell",
  worthLevelling: [],
  ...patch,
});

const reviewOf = (items: ItemReview[]): InventoryReview => ({
  builds: { Menes: [] },
  cap: 1000,
  count: items.length,
  items,
  overCap: 0,
  plans: { Menes: "inUse" },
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
  test("only free, unlocked sell verdicts, least useful first", () => {
    const candidates = sellCandidates(
      reviewOf([
        entry("good", {}, { fit: 0.4, value: 0.4 }),
        entry("bad", {}, { fit: 0.5, value: 0.1 }),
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

describe("selecting with filters on", () => {
  test("selecting what is shown keeps what was chosen, and counts what is hidden", () => {
    const [hat, ring, neck] = [entry("hat"), entry("ring"), entry("neck")];
    const candidates = [hat, ring, neck];
    const chosen = withChosen(new Set(["hat"]), [ring]);
    expect([...chosen]).toEqual(["hat", "ring"]);

    const selected = stillSellable(chosen, candidates);
    expect(countHidden(selected, [ring, neck])).toBe(1);
    expect(countHidden(selected, candidates)).toBe(0);
  });
});

describe("SELL_SORTERS", () => {
  const plain = entry(
    "plain",
    { level: 3, rarity: 2 },
    { fit: 0.4, value: 0.1 }
  );
  const rich = entry(
    "rich",
    { level: 1, rarity: 5 },
    { fit: 0.2, sellEmbers: 500, value: 0.2 }
  );
  const order = (sort: keyof typeof SELL_SORTERS): string[] =>
    [plain, rich].toSorted(SELL_SORTERS[sort]).map(({ item }) => item.id);

  test("each puts the easiest to let go, or the most embers, first", () => {
    expect(order("fit")).toEqual(["rich", "plain"]);
    expect(order("value")).toEqual(["plain", "rich"]);
    expect(order("embers")).toEqual(["rich", "plain"]);
    expect(order("rarity")).toEqual(["plain", "rich"]);
    expect(order("level")).toEqual(["rich", "plain"]);
  });
});
