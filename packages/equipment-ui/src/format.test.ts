import { describe, expect, test } from "bun:test";

import { formatFit, formatGain, formatStat, timeAgo } from "./format.ts";

describe("formatStat", () => {
  test("flat stats are whole numbers", () => {
    expect(formatStat("Attack", "add", 19)).toBe("+19");
    expect(formatStat("MaxHitPoints", "add", 111.4)).toBe("+111");
  });

  test("percent attributes and fraction stats read as percentages", () => {
    expect(formatStat("Attack", "mul", 0.038)).toBe("+3.8%");
    expect(formatStat("CritChance", "add", 0.0222)).toBe("+2.2%");
    expect(formatStat("BasicAttackDamageTakenAmp", "add", -0.075)).toBe(
      "−7.5%"
    );
  });

  test("initial focus is in seconds", () => {
    expect(formatStat("InitialFocusInSecondsBonus", "add", 0.5)).toBe("+0.5s");
  });
});

describe("formatFit and formatGain", () => {
  test("rounds to whole percentages", () => {
    expect(formatFit(0.856)).toBe("86%");
    expect(formatGain(3, 0.125)).toBe("+13%");
    expect(formatGain(2.34, null)).toBe("+2.3");
  });
});

describe("timeAgo", () => {
  test("uses the largest sensible unit", () => {
    const now = 10_000_000_000;
    expect(timeAgo(now - 10_000, now)).toBe("just now");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5 minutes ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3 hours ago");
  });
});
