const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/** "3 d 4 h", "2 h 10 min", "5 min": the two largest units. */
export const formatDuration = (duration: number): string => {
  const minutes = Math.max(1, Math.round(duration / MS_PER_MINUTE));
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const days = Math.floor(hours / HOURS_PER_DAY);
  if (hours === 0) {
    return `${minutes} min`;
  }
  const [large, small] =
    days > 0
      ? [`${days} d`, `${hours % HOURS_PER_DAY} h`]
      : [`${hours} h`, `${minutes % MINUTES_PER_HOUR} min`];
  return small.startsWith("0 ") ? large : `${large} ${small}`;
};

/** `formatDuration`, with the last minute in seconds: "45 s". For a countdown that ticks. */
export const formatTicking = (duration: number): string =>
  duration < MS_PER_MINUTE
    ? `${Math.max(0, Math.ceil(duration / MS_PER_SECOND))} s`
    : formatDuration(duration);
