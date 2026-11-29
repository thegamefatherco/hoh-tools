import {
  createPreset,
  parsePresetFile,
  parsePresets,
  serializePresets,
  upsertPreset,
} from "@hoh-tools/city-layout/presets";
import type { Preset } from "@hoh-tools/city-layout/presets";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "hoh-tools.city-layout.presets";

/** Reads the saved presets. Storage may be unavailable; presets then live for the page only. */
const loadPresets = (): Preset[] => {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text === null ? [] : parsePresets(text);
  } catch {
    return [];
  }
};

const savePresets = (presets: readonly Preset[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, serializePresets(presets));
  } catch {
    // Storage is unavailable or full: presets are not remembered.
  }
};

export interface Presets {
  /** Adds a preset from a file's text; returns an error message or the added preset. */
  importText: (text: string) => { error: string } | { preset: Preset };
  presets: readonly Preset[];
  remove: (id: string) => void;
  /** Saves a city's setup under a name, replacing a preset of that city with the same name. */
  save: (name: string, city: string, setup: CitySetup) => Preset;
}

/** Named city setups kept in the browser. Client-only: it reads local storage. */
export const usePresets = (): Presets => {
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  // Skips writing back a list that just arrived from another page.
  const fromStorage = useRef(false);

  useEffect(() => {
    if (fromStorage.current) {
      fromStorage.current = false;
      return;
    }
    savePresets(presets);
  }, [presets]);

  // Another page of the extension (side panel or tab) changed the presets: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== STORAGE_KEY) {
        return;
      }
      fromStorage.current = true;
      setPresets(event.newValue === null ? [] : parsePresets(event.newValue));
    };
    addEventListener("storage", onStorage);
    return () => {
      removeEventListener("storage", onStorage);
    };
  }, []);

  const save = useCallback(
    (name: string, city: string, setup: CitySetup): Preset => {
      const preset = createPreset(name, city, setup);
      setPresets((current) => upsertPreset(current, preset));
      return preset;
    },
    []
  );

  const remove = useCallback((id: string): void => {
    setPresets((current) => current.filter((preset) => preset.id !== id));
  }, []);

  const importText = useCallback(
    (text: string): { error: string } | { preset: Preset } => {
      const parsed = parsePresetFile(text);
      if (!parsed.ok) {
        return { error: parsed.error };
      }
      // Imports never overwrite: a shared file can carry a name the player already uses.
      setPresets((current) => [...current, parsed.preset]);
      return { preset: parsed.preset };
    },
    []
  );

  return { importText, presets, remove, save };
};
