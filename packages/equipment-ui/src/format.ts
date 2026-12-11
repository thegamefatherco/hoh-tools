import type { Calc } from "@hoh-tools/equipment/data";

/** Stats the game shows as plain numbers when added flat; everything else reads as a percentage. */
const FLAT_STATS: ReadonlySet<string> = new Set([
  "Attack",
  "Defense",
  "MaxHitPoints",
]);
const SECONDS_STATS: ReadonlySet<string> = new Set([
  "InitialFocusInSecondsBonus",
]);

const PERCENT = 100;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const trim = (value: number, digits: number): string =>
  Number(value.toFixed(digits)).toString();

/** "+45", "+3.5%", "+1s"; negative values keep their sign. */
export const formatStat = (stat: string, calc: Calc, value: number): string => {
  const sign = value < 0 ? "−" : "+";
  const size = Math.abs(value);
  if (calc === "add" && FLAT_STATS.has(stat)) {
    return `${sign}${Math.round(size)}`;
  }
  if (calc === "add" && SECONDS_STATS.has(stat)) {
    return `${sign}${trim(size, 2)}s`;
  }
  return `${sign}${trim(size * PERCENT, 1)}%`;
};

/** A fit (score over the best possible) as a whole percentage. */
export const formatFit = (fit: number): string =>
  `${Math.round(fit * PERCENT)}%`;

/** Scores are in "average rolls"; one decimal is plenty. */
export const formatScore = (score: number): string => score.toFixed(1);

/** "+12%" for a relative gain, or the absolute gain when there's nothing to compare with. */
export const formatGain = (gain: number, ratio: number | null): string => {
  if (ratio === null) {
    return `+${formatScore(gain)}`;
  }
  const sign = ratio < 0 ? "−" : "+";
  return `${sign}${Math.round(Math.abs(ratio) * PERCENT)}%`;
};

export const formatEmbers = (embers: number): string =>
  embers.toLocaleString("en-US");

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "just now", "5 minutes ago", "2 hours ago". */
export const timeAgo = (at: number, now = Date.now()): string => {
  const minutes = Math.round((now - at) / MS_PER_MINUTE);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < MINUTES_PER_HOUR) {
    return relative.format(-minutes, "minute");
  }
  const hours = Math.round(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) {
    return relative.format(-hours, "hour");
  }
  return relative.format(-Math.round(hours / HOURS_PER_DAY), "day");
};
