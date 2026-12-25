import { describe, expect, test } from "bun:test";

import {
  itemIconName,
  statIconCandidates,
  statIconName,
} from "../src/icons.ts";

describe("icon names", () => {
  test("a percentage boost prefers the _percent stat icon", () => {
    expect(statIconCandidates("Attack", "mul")).toEqual([
      "icon_unit_stat_Attack_percent",
      "icon_unit_stat_Attack",
    ]);
  });

  test("a flat boost prefers the plain stat icon", () => {
    expect(statIconCandidates("BurnDamageAmp", "add")).toEqual([
      "icon_unit_stat_BurnDamageAmp",
      "icon_unit_stat_BurnDamageAmp_percent",
    ]);
  });

  test("output names", () => {
    expect(statIconName("MaxHitPoints", "mul")).toBe("MaxHitPoints-mul");
    expect(itemIconName("Maori", "Hat")).toBe("Maori_Hat");
  });
});
