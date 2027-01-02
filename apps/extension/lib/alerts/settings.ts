import { formatDuration } from "@hoh-tools/events-ui/duration";
import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";

import { ALERT_DEFINITIONS, alertDefinition } from "./alert-definitions";
import type { AlertDefinition, AlertGroupId } from "./alert-definitions";
import { renderTemplate } from "./alert-template";
import type { TemplateValues } from "./alert-template";
import type { QuietHours } from "./quiet-hours";

export const ALERT_KINDS = [
  "building",
  "expansion",
  "production",
] as const satisfies readonly TimerKind[];

/** How long before the end an alert can come, in minutes; 0 is at the end. */
export const LEAD_MINUTES = [0, 5, 15, 30, 60] as const;
/** How long "Snooze" puts an alert off, in minutes. */
export const SNOOZE_MINUTES = [5, 15, 30, 60] as const;

export type AlertWhen =
  /** Only for resources. */
  | { amount: number; kind: "amount" }
  /** 0 minutes is at the end. */
  | { kind: "before"; minutes: number };

/** What the player changed about an alert, or about all alerts of a group. */
export interface AlertRule {
  isOn?: boolean;
  message?: string;
  /** Types of buildings that don't alert, such as "farm". Only productions have it. */
  mutedTypes?: readonly string[];
  /** One of the player's sounds. Null is the browser's own, which a deleted one also becomes. */
  soundId?: string | null;
  title?: string;
  when?: AlertWhen;
}

/** What the player set, for all worlds. */
export interface AlertSettings {
  /** What counts for every alert of a group that has no choice of its own. */
  groups: Readonly<
    Partial<Record<AlertGroupId, Pick<AlertRule, "soundId" | "when">>>
  >;
  isPaused: boolean;
  /** Cultures whose cities don't alert: an allied city gets a new id every time it is played. */
  mutedCultures?: readonly string[];
  quietHours: QuietHours;
  /** By the id of the alert's definition. */
  rules: Readonly<Record<string, AlertRule>>;
  snoozeMinutes: number;
  /** Of the player's own sounds, in percent. The browser's sound can't be changed. */
  volume: number;
}

/** A rule with every choice made: the alert's own, else its group's, else the default. */
export interface ResolvedRule {
  isOn: boolean;
  message: string;
  mutedTypes: readonly string[];
  /** Undefined is the browser's own. */
  soundId: string | undefined;
  title: string;
  when: AlertWhen;
}

const MS_PER_MINUTE = 60_000;
const AT_THE_END: AlertWhen = { kind: "before", minutes: 0 };

/** "Arabia_Petra" → "Arabia". */
export const cultureOf = (cityId: string): string =>
  cityId.split("_")[0] ?? cityId;

const whenOf = (
  { timing }: AlertDefinition,
  own: AlertWhen | undefined,
  group: AlertWhen | undefined
): AlertWhen =>
  timing === "amount" || timing === "before"
    ? (own ?? group ?? AT_THE_END)
    : AT_THE_END;

export const resolveRule = (
  { groups, rules }: AlertSettings,
  id: string
): ResolvedRule => {
  const definition = alertDefinition(id);
  const own = rules[id] ?? {};
  const group = groups[definition.group] ?? {};
  const soundId = own.soundId === undefined ? group.soundId : own.soundId;
  return {
    // Each event reminder is a choice of its own.
    isOn: definition.timing === "own" || (own.isOn ?? false),
    message: own.message ?? definition.message,
    mutedTypes: own.mutedTypes ?? [],
    soundId: soundId ?? undefined,
    title: own.title ?? definition.title,
    when: whenOf(definition, own.when, group.when),
  };
};

/** How many alerts that are on play a sound, by their own choice or their group's. */
export const alertsWithSound = (
  settings: AlertSettings,
  soundId: string
): number =>
  ALERT_DEFINITIONS.filter(({ id }) => {
    const rule = resolveRule(settings, id);
    return rule.isOn && rule.soundId === soundId;
  }).length;

const WORD_AT_THE_END: Readonly<Record<AlertGroupId, string>> = {
  cities: "ready",
  events: "",
  resources: "full",
};

/** Made-up values as an alert would have them when it comes as the player chose. */
export const sampleValues = (
  settings: AlertSettings,
  id: string
): TemplateValues => {
  const { group, sample } = alertDefinition(id);
  const { when } = resolveRule(settings, id);
  if (when.kind === "amount") {
    const amount = when.amount.toLocaleString("en");
    return { ...sample, amount, status: `reached ${amount}` };
  }
  return when.minutes === 0
    ? sample
    : {
        ...sample,
        status: `${WORD_AT_THE_END[group]} in ${formatDuration(when.minutes * MS_PER_MINUTE)}`,
      };
};

/** The notification of an alert, in the player's words. */
export const alertContent = (
  settings: AlertSettings,
  id: string,
  values: TemplateValues
): { message: string; soundId: string | undefined; title: string } => {
  const { message, soundId, title } = resolveRule(settings, id);
  return {
    message: renderTemplate(message, values),
    soundId,
    title: renderTemplate(title, values),
  };
};

/** Milliseconds before the end; 0 for an alert at an amount. */
export const leadOf = ({ when }: Pick<ResolvedRule, "when">): number =>
  when.kind === "before" ? when.minutes * MS_PER_MINUTE : 0;

export type LeadTimes = Readonly<Record<TimerKind, number>>;

/** Milliseconds before the end, by kind. What doesn't alert has no early warning to use up. */
export const leadTimesOf = (settings: AlertSettings): LeadTimes => {
  const leadTime = (kind: TimerKind): number => {
    const rule = resolveRule(settings, kind);
    return rule.isOn && !settings.isPaused ? leadOf(rule) : 0;
  };
  return {
    building: leadTime("building"),
    expansion: leadTime("expansion"),
    production: leadTime("production"),
  };
};

export const MAX_VOLUME = 100;
const DEFAULT_SNOOZE = 15;

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  groups: {},
  isPaused: false,
  quietHours: { from: "22:00", isOn: false, to: "07:00" },
  rules: {},
  snoozeMinutes: DEFAULT_SNOOZE,
  volume: MAX_VOLUME,
};
