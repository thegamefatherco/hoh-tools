import { describe, expect, test } from "bun:test";

import { ALERT_DEFINITIONS } from "./alert-definitions";
import { renderTemplate, unknownPlaceholders } from "./alert-template";
import {
  alertContent,
  alertsWithSound,
  DEFAULT_ALERT_SETTINGS,
  leadTimesOf,
  resolveRule,
  sampleValues,
} from "./settings";
import type { AlertSettings } from "./settings";
import { migrateSettings } from "./settings-migration";

const MINUTE = 60_000;
const settings = (change: Partial<AlertSettings>): AlertSettings => ({
  ...DEFAULT_ALERT_SETTINGS,
  ...change,
});

test("every alert has its own id, and a text with placeholders it knows", () => {
  const ids = ALERT_DEFINITIONS.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const { message, sample, title } of ALERT_DEFINITIONS) {
    const text = `${title}\n${message}`;
    expect(unknownPlaceholders(text, Object.keys(sample))).toEqual([]);
    expect(renderTemplate(title, sample)).not.toBe("");
  }
});

describe("resolveRule", () => {
  test("takes the alert's own choice, then its group's, then the default", () => {
    const own = settings({
      groups: {
        cities: { soundId: "bell", when: { kind: "before", minutes: 15 } },
      },
      rules: {
        building: { isOn: true },
        expansion: { soundId: null, when: { kind: "before", minutes: 0 } },
      },
    });
    expect(resolveRule(own, "building")).toMatchObject({
      isOn: true,
      soundId: "bell",
      when: { kind: "before", minutes: 15 },
    });
    expect(resolveRule(own, "expansion")).toMatchObject({
      isOn: false,
      soundId: undefined,
      when: { kind: "before", minutes: 0 },
    });
    expect(resolveRule(own, "resource:pvp_energy").soundId).toBeUndefined();
  });

  test("an alert nobody can foresee has no early warning", () => {
    const early = settings({
      groups: { resources: { when: { kind: "before", minutes: 30 } } },
    });
    expect(resolveRule(early, "resource:coins").when).toEqual({
      kind: "before",
      minutes: 0,
    });
    expect(resolveRule(early, "resource:pvp_energy").when).toEqual({
      kind: "before",
      minutes: 30,
    });
  });
});

test("only alerts that are on have a lead time", () => {
  const when = { kind: "before", minutes: 5 } as const;
  const rules = {
    building: { isOn: true, when },
    expansion: { isOn: false, when },
  };
  expect(leadTimesOf(settings({ rules }))).toEqual({
    building: 5 * MINUTE,
    expansion: 0,
    production: 0,
  });
  expect(leadTimesOf(settings({ isPaused: true, rules })).building).toBe(0);
});

test("uses the player's words", () => {
  const own = settings({
    rules: { "event-start": { title: "Go: {name}" } },
  });
  expect(
    alertContent(own, "event-start", { name: "PvP", time: "2 d", world: "un1" })
  ).toEqual({
    message: "Ends in 2 d · un1",
    soundId: undefined,
    title: "Go: PvP",
  });
});

test("previews an alert as it would come", () => {
  const own = settings({
    rules: {
      building: { when: { kind: "before", minutes: 15 } },
      "resource:campaign_energy": { when: { amount: 80, kind: "amount" } },
    },
  });
  const titleOf = (id: string): string =>
    alertContent(own, id, sampleValues(own, id)).title;
  expect(titleOf("resource:campaign_energy")).toBe("Stamina: reached 80");
  expect(titleOf("resource:pvp_energy")).toBe("Arena Tokens: full");
  expect(titleOf("building")).toBe("2 buildings ready in 15 min");
});

describe("migrateSettings", () => {
  test("keeps what the player chose before there were definitions", () => {
    expect(
      migrateSettings({
        isPaused: true,
        mutedCultures: ["Arabia"],
        reminderSoundId: "horn",
        rules: {
          building: { isOn: true, leadMinutes: 5, soundId: "bell" },
          production: { isOn: false, mutedTypes: ["farm"] },
        },
        volume: 40,
      })
    ).toEqual({
      groups: { events: { soundId: "horn" } },
      isPaused: true,
      mutedCultures: ["Arabia"],
      quietHours: { from: "22:00", isOn: false, to: "07:00" },
      rules: {
        building: {
          isOn: true,
          soundId: "bell",
          when: { kind: "before", minutes: 5 },
        },
        production: { isOn: false, mutedTypes: ["farm"] },
      },
      snoozeMinutes: 15,
      volume: 40,
    });
  });

  test("leaves moved settings alone", () => {
    expect(migrateSettings(DEFAULT_ALERT_SETTINGS)).toBe(
      DEFAULT_ALERT_SETTINGS
    );
  });
});

test("counts the alerts that play a sound: on, by their own choice or their group's", () => {
  const sounding = settings({
    groups: { cities: { soundId: "bell" } },
    rules: {
      building: { isOn: true },
      expansion: { isOn: true, soundId: null },
      production: { isOn: false },
    },
  });
  expect(alertsWithSound(sounding, "bell")).toBe(1);
  expect(alertsWithSound(sounding, "other")).toBe(0);
});
