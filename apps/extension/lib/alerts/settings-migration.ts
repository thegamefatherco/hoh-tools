import { DEFAULT_ALERT_SETTINGS } from "./settings";
import type { AlertRule, AlertSettings } from "./settings";

/** Settings as they were stored up to version 0.3, when there were only three alerts. */
interface FirstSettings {
  isPaused?: boolean;
  mutedCultures?: readonly string[];
  reminderSoundId?: string;
  rules?: Readonly<
    Record<
      string,
      {
        isOn?: boolean;
        leadMinutes?: number;
        mutedTypes?: readonly string[];
        soundId?: string;
      }
    >
  >;
  volume?: number;
}

/** Keeps the player's choices. Settings that have been moved already stay as they are. */
export const migrateSettings = (
  stored: AlertSettings | FirstSettings
): AlertSettings => {
  if ("groups" in stored) {
    return stored;
  }
  const { reminderSoundId, rules = {}, ...kept } = stored as FirstSettings;
  return {
    ...DEFAULT_ALERT_SETTINGS,
    ...kept,
    groups:
      reminderSoundId === undefined
        ? {}
        : { events: { soundId: reminderSoundId } },
    rules: Object.fromEntries(
      Object.entries(rules).map(([id, { leadMinutes, ...rule }]) => [
        id,
        {
          ...rule,
          ...(leadMinutes !== undefined && {
            when: { kind: "before", minutes: leadMinutes },
          }),
        } satisfies AlertRule,
      ])
    ),
  };
};
