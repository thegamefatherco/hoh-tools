import { describe, expect, test } from "bun:test";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import {
  addToInventory,
  limitViolations,
  parseState,
  parseStateText,
  serializeState,
} from "../src/setup.ts";

const SIEGE_40 = "LateGothicEra_Barracks_Siege_3";
const SIEGE_LOWER = "LateGothicEra_Barracks_Siege_2";
const HOME = "LateGothicEra_Home_Average_3";

describe("saved setup", () => {
  test("the sample setup round-trips", () => {
    const parsed = parseState(sampleSetup);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    // Saves from before the intensity and compute options gain their defaults.
    expect(JSON.parse(serializeState(parsed.state))).toEqual({
      ...sampleSetup,
      opts: { ...sampleSetup.opts, backend: "cpu", intensity: "balanced" },
    });
  });

  test("rejects text without cities", () => {
    expect(parseStateText("{}").ok).toBe(false);
    expect(parseStateText("not json").ok).toBe(false);
  });

  test("bad options fall back to defaults; unknown cities to the Capital", () => {
    const parsed = parseState({
      cities: {},
      city: "Atlantis",
      opts: {
        backend: "quantum",
        intensity: "ludicrous",
        model: "cubic",
        seconds: 7,
      },
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.city).toBe("Capital");
      expect(parsed.state.opts.model).toBe("tiered");
      expect(parsed.state.opts.seconds).toBe(20);
      expect(parsed.state.opts.intensity).toBe("balanced");
      expect(parsed.state.opts.backend).toBe("cpu");
    }
  });
});

const name = (id: string): string => id;

describe("limits", () => {
  test("a second siege barracks replaces the first", () => {
    const first = addToInventory([], SIEGE_40, 1, name);
    const second = addToInventory(first.inventory, SIEGE_LOWER, 1, name);
    expect(second.inventory).toEqual([{ id: SIEGE_LOWER, qty: 1 }]);
    expect(second.notice).toContain("Replaced");
  });

  test("quantities are capped at the limit", () => {
    const added = addToInventory([], SIEGE_40, 3, name);
    expect(added.inventory).toEqual([{ id: SIEGE_40, qty: 1 }]);
    expect(addToInventory(added.inventory, SIEGE_40, 1, name).notice).toContain(
      "Limit reached"
    );
  });

  test("unlimited buildings stack", () => {
    const once = addToInventory([], HOME, 2, name);
    expect(addToInventory(once.inventory, HOME, 3, name).inventory).toEqual([
      { id: HOME, qty: 5 },
    ]);
  });

  test("violations from a loaded setup are reported", () => {
    expect(
      limitViolations([
        { id: SIEGE_40, qty: 1 },
        { id: SIEGE_LOWER, qty: 1 },
      ])
    ).toEqual(["Siege Barracks"]);
  });
});
