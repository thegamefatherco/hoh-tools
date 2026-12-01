import { describe, expect, test } from "bun:test";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import {
  createPreset,
  parsePresetFile,
  parsePresets,
  presetFileName,
  presetName,
  PRESET_FILE_KIND,
  serializePresetFile,
  serializePresets,
  upsertPreset,
} from "../src/presets.ts";
import { parseState } from "../src/setup.ts";
import type { CitySetup } from "../src/setup.ts";

const capitalSetup = (): CitySetup => {
  const parsed = parseState(sampleSetup);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  const setup = parsed.state.cities.Capital;
  if (setup === undefined) {
    throw new Error("The sample has no Capital");
  }
  return setup;
};

const CREATED_AT = 1_700_000_000_000;

describe("presets", () => {
  test("a preset file round-trips with a fresh id", () => {
    const preset = createPreset(
      "  My layout ",
      "Capital",
      capitalSetup(),
      CREATED_AT
    );
    expect(preset.name).toBe("My layout");
    const parsed = parsePresetFile(serializePresetFile(preset));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.preset.id).not.toBe(preset.id);
    expect({ ...parsed.preset, id: preset.id }).toEqual(preset);
  });

  test("the file does not carry the local id", () => {
    const preset = createPreset("A", "Capital", capitalSetup());
    const file = JSON.parse(serializePresetFile(preset));
    expect(file.kind).toBe(PRESET_FILE_KIND);
    expect(file.preset.id).toBeUndefined();
  });

  test("rejects malformed JSON", () => {
    const parsed = parsePresetFile("{nope");
    expect(parsed.ok).toBe(false);
  });

  test("points full setups to Save / load", () => {
    const parsed = parsePresetFile(JSON.stringify(sampleSetup));
    expect(parsed).toEqual({
      error: "this is a full setup: load it from Save / load instead",
      ok: false,
    });
  });

  test("rejects other JSON", () => {
    const parsed = parsePresetFile(JSON.stringify({ hello: "world" }));
    expect(parsed).toEqual({
      error: "not a city layout preset file",
      ok: false,
    });
  });

  test("rejects newer versions and unknown cities", () => {
    const preset = createPreset("A", "Capital", capitalSetup());
    const file = JSON.parse(serializePresetFile(preset));
    expect(parsePresetFile(JSON.stringify({ ...file, version: 2 })).ok).toBe(
      false
    );
    const unknown = parsePresetFile(
      JSON.stringify({ ...file, preset: { ...file.preset, city: "Atlantis" } })
    );
    expect(unknown).toEqual({ error: 'unknown city "Atlantis"', ok: false });
  });

  test("rejects an empty name", () => {
    const preset = createPreset("A", "Capital", capitalSetup());
    const file = JSON.parse(serializePresetFile(preset));
    const parsed = parsePresetFile(
      JSON.stringify({ ...file, preset: { ...file.preset, name: "  " } })
    );
    expect(parsed.ok).toBe(false);
  });

  test("broken setup fields fall back to defaults", () => {
    const preset = createPreset("A", "Capital", capitalSetup());
    const file = JSON.parse(serializePresetFile(preset));
    const parsed = parsePresetFile(
      JSON.stringify({
        ...file,
        preset: { ...file.preset, setup: { ...file.preset.setup, weights: 5 } },
      })
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.preset.setup.weights).toEqual({});
    }
  });

  test("the stored list drops broken entries", () => {
    const good = createPreset("Good", "Capital", capitalSetup());
    const text = serializePresets([good]).replace(
      /^\[/u,
      '[{"id":"x","name":"","city":"Capital"},'
    );
    expect(parsePresets(text)).toEqual([good]);
    expect(parsePresets("not json")).toEqual([]);
    expect(parsePresets("{}")).toEqual([]);
  });

  test("upsert replaces a preset with the same city and name", () => {
    const first = createPreset("Main", "Capital", capitalSetup(), 1);
    const other = createPreset("Other", "Capital", capitalSetup(), 2);
    const again = createPreset("main", "Capital", capitalSetup(), 3);
    const list = upsertPreset(upsertPreset([first, other], again), again);
    expect(list).toHaveLength(2);
    expect(list[0]?.id).toBe(first.id);
    expect(list[0]?.createdAt).toBe(3);
  });

  test("names and file names", () => {
    expect(presetName("   ")).toBeNull();
    expect(presetName("x".repeat(61))).toBeNull();
    const preset = createPreset("Max Coins! (v2)", "Capital", capitalSetup());
    expect(presetFileName(preset)).toBe("hoh-capital-max-coins-v2.json");
  });
});
