import { describe, expect, test } from "bun:test";

import {
  parsePlanOverrides,
  planChoice,
  plannedHeroName,
  setPlanChoice,
} from "./hero-plans.ts";

describe("plan choices", () => {
  test("set, read and go back to automatic", () => {
    const later = setPlanChoice({}, "Menelaus", "later");
    expect(planChoice(later, "Menelaus")).toBe("later");
    expect(planChoice(later, "JaneAusten")).toBe("auto");
    const both = setPlanChoice(later, "JaneAusten", "unlikely");
    expect(both).toEqual({ JaneAusten: "unlikely", Menelaus: "later" });
    expect(setPlanChoice(both, "Menelaus", "auto")).toEqual({
      JaneAusten: "unlikely",
    });
  });
});

describe("parsePlanOverrides", () => {
  test("keeps what is valid and drops the rest", () => {
    expect(
      parsePlanOverrides({
        HuaMulan: "inUse",
        JaneAusten: "unlikely",
        Leonidas: 3,
        Menelaus: "later",
        NotAHero: "later",
      })
    ).toEqual({ JaneAusten: "unlikely", Menelaus: "later" });
  });

  test("anything damaged is automatic for every hero", () => {
    for (const value of [null, undefined, "later", 1, ["later"]]) {
      expect(parsePlanOverrides(value)).toEqual({});
    }
  });
});

describe("plannedHeroName", () => {
  test("only heroes for later are marked", () => {
    expect(plannedHeroName("JaneAusten", "later")).toBe("Later · Jane Austen");
    expect(plannedHeroName("HuaMulan", "inUse")).toBe("Hua Mulan");
  });
});
