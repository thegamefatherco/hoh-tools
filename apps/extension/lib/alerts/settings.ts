import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";

export const ALERT_KINDS = [
  "building",
  "expansion",
  "production",
] as const satisfies readonly TimerKind[];

/** How long before the end an alert can come, in minutes; 0 is at the end. */
export const LEAD_MINUTES = [0, 5, 15, 30, 60] as const;

export interface AlertRule {
  isOn: boolean;
  /** Minutes before the end; at the end without it. */
  leadMinutes?: number;
  /** Types of buildings that don't alert, such as "farm". Only productions have it. */
  mutedTypes?: readonly string[];
  /** One of the player's sounds; the browser's own without it, or once it is deleted. */
  soundId?: string;
}

/** What the player set, for all worlds. */
export interface AlertSettings {
  isPaused: boolean;
  /** Cultures whose cities don't alert: an allied city gets a new id every time it is played. */
  mutedCultures?: readonly string[];
  /** The sound of event reminders, like `AlertRule.soundId`. */
  reminderSoundId?: string;
  rules: Readonly<Record<TimerKind, AlertRule>>;
  /** Of the player's own sounds, in percent. The browser's sound can't be changed. */
  volume: number;
}

const MS_PER_MINUTE = 60_000;

/** "Arabia_Petra" → "Arabia". */
export const cultureOf = (cityId: string): string =>
  cityId.split("_")[0] ?? cityId;

export type LeadTimes = Readonly<Record<TimerKind, number>>;

/** Milliseconds before the end, by kind. What doesn't alert has no early warning to use up. */
export const leadTimesOf = ({ isPaused, rules }: AlertSettings): LeadTimes => {
  const leadOf = ({ isOn, leadMinutes }: AlertRule): number =>
    isOn && !isPaused ? (leadMinutes ?? 0) * MS_PER_MINUTE : 0;
  return {
    building: leadOf(rules.building),
    expansion: leadOf(rules.expansion),
    production: leadOf(rules.production),
  };
};

export const MAX_VOLUME = 100;

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  isPaused: false,
  rules: {
    building: { isOn: false },
    expansion: { isOn: false },
    production: { isOn: false },
  },
  volume: MAX_VOLUME,
};
