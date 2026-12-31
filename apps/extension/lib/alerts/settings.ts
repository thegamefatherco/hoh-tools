import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";

export const ALERT_KINDS = [
  "building",
  "expansion",
  "production",
] as const satisfies readonly TimerKind[];

export interface AlertRule {
  isOn: boolean;
  /** One of the player's sounds; the browser's own without it, or once it is deleted. */
  soundId?: string;
}

/** What the player set, for all worlds. */
export interface AlertSettings {
  isPaused: boolean;
  rules: Readonly<Record<TimerKind, AlertRule>>;
  /** Of the player's own sounds, in percent. The browser's sound can't be changed. */
  volume: number;
}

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
