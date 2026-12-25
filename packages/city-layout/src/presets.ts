// oxlint-disable promise/prefer-await-to-then -- zod's `.catch()` is a schema fallback value, not a promise
import { z } from "zod";

import { cityById } from "./data.ts";
import { citySetupSchema, describeIssue } from "./setup.ts";
import type { CitySetup } from "./setup.ts";

/**
 * Presets: named snapshots of one city's setup (buildings, expansions, weights and the
 * optimized layout). They are kept in the browser and can be exported as files to share.
 */

export const PRESET_FILE_KIND = "hoh-tools.city-layout.preset";
export const PRESET_FILE_VERSION = 1;
export const PRESET_NAME_MAX = 60;

const nameSchema = z.string().trim().min(1).max(PRESET_NAME_MAX);

const presetBodySchema = z.object({
  city: z.string(),
  createdAt: z.number().catch(0),
  name: nameSchema,
  setup: citySetupSchema,
});

const presetSchema = presetBodySchema.extend({ id: z.string().min(1) });

const presetFileSchema = z.object({
  kind: z.literal(PRESET_FILE_KIND),
  preset: presetBodySchema,
  version: z.literal(PRESET_FILE_VERSION),
});

export type Preset = z.infer<typeof presetSchema>;

export type PresetParseResult =
  | { ok: true; preset: Preset }
  | { error: string; ok: false };

const newId = (): string => crypto.randomUUID();

/** A trimmed preset name, or null when it is empty or too long. */
export const presetName = (name: string): string | null => {
  const parsed = nameSchema.safeParse(name);
  return parsed.success ? parsed.data : null;
};

export const createPreset = (
  name: string,
  city: string,
  setup: CitySetup,
  now: number = Date.now()
): Preset => ({
  city,
  createdAt: now,
  id: newId(),
  name: presetName(name) ?? "Untitled",
  setup: structuredClone(setup),
});

/** The shareable file for a preset. Its id stays local. */
export const serializePresetFile = (preset: Preset): string =>
  JSON.stringify(
    {
      kind: PRESET_FILE_KIND,
      preset: {
        city: preset.city,
        createdAt: preset.createdAt,
        name: preset.name,
        setup: preset.setup,
      },
      version: PRESET_FILE_VERSION,
    },
    null,
    2
  );

const parseJson = (
  text: string
): { ok: true; value: unknown } | { error: string; ok: false } => {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    };
  }
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Reads a preset file. The imported preset gets a fresh id. */
export const parsePresetFile = (text: string): PresetParseResult => {
  const json = parseJson(text);
  if (!json.ok) {
    return json;
  }
  if (!isObject(json.value) || json.value.kind !== PRESET_FILE_KIND) {
    return {
      error:
        isObject(json.value) && "cities" in json.value
          ? "this is a full setup: load it from Save / load instead"
          : "not a city layout preset file",
      ok: false,
    };
  }
  if (json.value.version !== PRESET_FILE_VERSION) {
    return { error: "made by a newer version of the tool", ok: false };
  }
  const parsed = presetFileSchema.safeParse(json.value);
  if (!parsed.success) {
    return { error: describeIssue(parsed.error), ok: false };
  }
  const body = parsed.data.preset;
  if (cityById(body.city) === undefined) {
    return { error: `unknown city "${body.city}"`, ok: false };
  }
  return { ok: true, preset: { ...body, id: newId() } };
};

/** Reads the stored preset list, dropping entries that no longer parse. */
export const parsePresets = (text: string): Preset[] => {
  const json = parseJson(text);
  if (!json.ok || !Array.isArray(json.value)) {
    return [];
  }
  const presets: Preset[] = [];
  for (const entry of json.value) {
    const parsed = presetSchema.safeParse(entry);
    if (parsed.success && cityById(parsed.data.city) !== undefined) {
      presets.push(parsed.data);
    }
  }
  return presets;
};

export const serializePresets = (presets: readonly Preset[]): string =>
  JSON.stringify(presets);

const NON_SLUG = /[^a-z0-9]+/gu;
const EDGE_DASHES = /^-+|-+$/gu;

const slug = (text: string): string =>
  text.toLowerCase().replaceAll(NON_SLUG, "-").replaceAll(EDGE_DASHES, "");

/** "hoh-capital-my-layout.json" */
export const presetFileName = (preset: Preset): string => {
  const parts = ["hoh", slug(preset.city), slug(preset.name)].filter(
    (part) => part.length > 0
  );
  return `${parts.join("-")}.json`;
};

/**
 * Adds or replaces a preset: one with the same city and name (ignoring case) is
 * overwritten in place, keeping its id.
 */
export const upsertPreset = (
  presets: readonly Preset[],
  preset: Preset
): Preset[] => {
  const key = preset.name.toLowerCase();
  const index = presets.findIndex(
    (entry) => entry.city === preset.city && entry.name.toLowerCase() === key
  );
  if (index === -1) {
    return [...presets, preset];
  }
  return presets.map((entry, position) =>
    position === index ? { ...preset, id: entry.id } : entry
  );
};
