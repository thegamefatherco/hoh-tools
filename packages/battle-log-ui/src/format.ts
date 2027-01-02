/** Numbers and times as the battle log writes them. */

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;
/** Above this, thousands are written as "12.3K". */
const COMPACT_FROM = 10_000;

const compact = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
  notation: "compact",
});
const when = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  hourCycle: "h23",
  timeStyle: "short",
});
const plain = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

/** "950", "9,870", "12.3K". */
export const formatAmount = (amount: number): string =>
  Math.abs(amount) < COMPACT_FROM
    ? plain.format(amount)
    : compact.format(amount);

/** "157,443". */
export const formatExact = (amount: number): string => plain.format(amount);

/** 0.686 → "69%". */
export const formatShare = (share: number): string =>
  `${Math.round(share * PERCENT)}%`;

/** "Jan 2, 2027, 06:08". */
export const formatWhen = (at: number): string => when.format(at);

/** A moment of a battle, in milliseconds: "0:07.3". */
export const formatClock = (at: number): string => {
  const seconds = Math.max(0, at) / MS_PER_SECOND;
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = Math.floor((seconds % SECONDS_PER_MINUTE) * 10) / 10;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
};

/** "17.4 s", "1 min 5 s". */
export const formatSeconds = (seconds: number): string => {
  if (seconds < SECONDS_PER_MINUTE) {
    return `${seconds.toFixed(1)} s`;
  }
  const whole = Math.round(seconds);
  return `${Math.floor(whole / SECONDS_PER_MINUTE)} min ${whole % SECONDS_PER_MINUTE} s`;
};

/** "1 battle", "12 battles". */
export const plural = (count: number, word: string): string =>
  `${plain.format(count)} ${word}${count === 1 ? "" : "s"}`;
