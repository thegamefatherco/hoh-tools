import { describe, expect, test } from "bun:test";

import {
  GUIDE_FILE_KIND,
  GUIDE_LIMITS,
  copyGuide,
  createGuide,
  createLine,
  guideFileName,
  parseGuideFile,
  parseGuides,
  serializeGuideFile,
  serializeGuides,
  setSlotTarget,
} from "../src/guides.ts";
import type { BuildGuide } from "../src/guides.ts";

const NOW = 1_700_000_000_000;
/** A Single Striker who can be starred up to five stars. */
const HERO = "WilliamTell";

const fullGuide = (): BuildGuide => {
  const guide = createGuide(HERO, NOW);
  const [loadout] = guide.loadouts;
  if (loadout === undefined) {
    throw new Error("A new build has a loadout");
  }
  return {
    ...guide,
    cons: [createLine("Dies fast")],
    goodAgainst: [{ comment: "Out of reach", id: "Healer", kind: "class" }],
    loadouts: [
      {
        ...setSlotTarget(loadout, "Ring", {
          main: ["AttackSpeed", "CritDamage"],
          subs: ["CritChance", "AttackBonus"],
        }),
        note: "Swap the ring early on",
        sets: ["Warrior", "Maori"],
      },
    ],
    name: "Boss killer",
    notes: "Line one\nLine two",
    pairedWith: [{ comment: "", id: "JuliusCaesar", kind: "hero" }],
    pantheon: {
      layer1_node1_SingleStriker: 1,
      layer1_node2_SingleStriker: 1,
    },
    pros: [createLine("Strong crits"), createLine("Long range")],
    relics: [
      { id: "Mjolnir", note: "", step: 14 },
      { id: "Lyre", note: "Cheaper", step: 9 },
    ],
    weakAgainst: [
      { comment: "", id: "Cavalry", kind: "unitType" },
      { comment: "", id: "red", kind: "color" },
    ],
  };
};

const withoutId = ({ id: _id, ...guide }: BuildGuide) => guide;

const readFile = (text: string) => {
  const result = parseGuideFile(text, NOW);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result;
};

const errorOf = (value: unknown): string => {
  const result = parseGuideFile(
    typeof value === "string" ? value : JSON.stringify(value),
    NOW
  );
  return result.ok ? "" : result.error;
};

const fileOf = (...builds: unknown[]) => ({
  builds,
  kind: GUIDE_FILE_KIND,
  version: 1,
});

describe("build files", () => {
  test("one build survives a round trip, with a fresh id", () => {
    const guide = fullGuide();
    const text = serializeGuideFile([guide]);
    expect(text).not.toContain(guide.id);
    const { dropped, guides, skipped } = readFile(text);
    expect([dropped, skipped]).toEqual([0, 0]);
    expect(guides.map(withoutId)).toEqual([withoutId(guide)]);
    expect(guides[0]?.id).not.toBe(guide.id);
  });

  test("several builds of one hero survive together", () => {
    const guide = fullGuide();
    const { guides } = readFile(serializeGuideFile([guide, copyGuide(guide)]));
    expect(guides.map(({ name }) => name)).toEqual([
      "Boss killer",
      "Boss killer copy",
    ]);
    expect(new Set(guides.map(({ id }) => id)).size).toBe(2);
  });

  test("says why a file can't be read", () => {
    expect(errorOf("{ nope")).toContain("JSON");
    expect(errorOf({ kind: "hoh-tools.city-layout.preset" })).toContain(
      "isn't a file of hero builds"
    );
    expect(errorOf({ ...fileOf({}), version: 2 })).toContain("newer version");
    expect(errorOf(fileOf())).toContain("no builds");
    expect(errorOf(fileOf({ heroId: "Nobody" }))).toContain("“Nobody”");
    expect(errorOf(fileOf("text"))).toContain("damaged");
  });

  test("an unknown hero doesn't stop the other builds", () => {
    const { guides, skipped } = readFile(
      JSON.stringify(fileOf({ heroId: "Nobody" }, { heroId: HERO }))
    );
    expect(guides).toHaveLength(1);
    expect(skipped).toBe(1);
  });

  test("leaves out and counts what the game doesn't allow", () => {
    const { dropped, guides } = readFile(
      JSON.stringify(
        fileOf({
          goodAgainst: [{ id: "Wizard", kind: "class" }],
          heroId: HERO,
          loadouts: [
            {
              name: "Main",
              sets: ["Warrior", "NoSuchSet"],
              // A Hand item's main stat is always Attack.
              slots: { Foot: {}, Hand: { main: ["Attack", "CritChance"] } },
            },
          ],
          pantheon: {
            layer1_node1_Healer: 1,
            layer1_node1_SingleStriker: 1,
            layer1_node2_SingleStriker: 1,
            layer1_node3_SingleStriker: 1,
          },
          relics: [
            // For Defenders only.
            { id: "TheLewisChessmen", step: 1 },
            { id: "Lyre", step: 99 },
            { id: "Mjolnir", step: 1 },
            { id: "Mjolnir", step: 2 },
          ],
        })
      )
    );
    expect(dropped).toBe(9);
    const [guide] = guides;
    expect(guide?.goodAgainst).toEqual([]);
    expect(guide?.loadouts[0]?.sets).toEqual(["Warrior"]);
    expect(guide?.loadouts[0]?.slots).toEqual({
      Hand: { main: ["Attack"], subs: [] },
    });
    expect(Object.keys(guide?.pantheon ?? {})).toEqual([
      "layer1_node1_SingleStriker",
      "layer1_node2_SingleStriker",
    ]);
    expect(guide?.relics).toEqual([{ id: "Mjolnir", note: "", step: 1 }]);
  });

  test("cuts texts at their limit", () => {
    const { dropped, guides } = readFile(
      JSON.stringify(
        fileOf({ heroId: HERO, name: "x".repeat(GUIDE_LIMITS.name + 1) })
      )
    );
    expect(guides[0]?.name).toHaveLength(GUIDE_LIMITS.name);
    expect(dropped).toBe(1);
  });

  test("names files after the hero and the build", () => {
    expect(guideFileName([fullGuide()])).toBe(
      "hoh-build-william-tell-boss-killer.json"
    );
    expect(guideFileName([fullGuide(), fullGuide()])).toBe("hoh-builds.json");
  });
});

describe("saved builds", () => {
  test("come back as they were, ids included", () => {
    const guides = [fullGuide(), createGuide(HERO, NOW)];
    expect(parseGuides(serializeGuides({ guides, unread: [] }))).toEqual({
      guides,
      unread: [],
    });
  });

  test("entries that can't be read are kept for the next save", () => {
    const guide = createGuide(HERO, NOW);
    const future = { heroId: "HeroOfTomorrow", name: "Later" };
    const saved = parseGuides(JSON.stringify([future, guide]));
    expect(saved).toEqual({ guides: [guide], unread: [future] });
    expect(JSON.parse(serializeGuides(saved))).toEqual([guide, future]);
  });

  test("a line being rewritten isn't lost while it is empty", () => {
    const guide = { ...createGuide(HERO, NOW), pros: [createLine("")] };
    const text = serializeGuides({ guides: [guide], unread: [] });
    expect(parseGuides(text).guides).toEqual([guide]);
  });

  test("nothing or nonsense saved is an empty list", () => {
    for (const text of [null, "", "{", "{}", "null"]) {
      expect(parseGuides(text)).toEqual({ guides: [], unread: [] });
    }
  });
});
