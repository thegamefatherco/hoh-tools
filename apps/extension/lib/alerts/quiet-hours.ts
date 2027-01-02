/** The hours without notifications, in the player's own time. */

export interface QuietHours {
  /** "22:00". */
  from: string;
  isOn: boolean;
  /** "07:00"; before `from` when they last past midnight. */
  to: string;
}

const MINUTES_PER_HOUR = 60;

const minuteOf = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
};

/**
 * When the running quiet hours end, or null outside of them. Goes by the clock on the wall, so a
 * change to or from summer time doesn't move the end.
 */
export const quietUntil = (
  { from, isOn, to }: QuietHours,
  now: number
): number | null => {
  const start = minuteOf(from);
  const stop = minuteOf(to);
  if (!isOn || start === stop || Number.isNaN(start + stop)) {
    return null;
  }
  const date = new Date(now);
  const minute = date.getHours() * MINUTES_PER_HOUR + date.getMinutes();
  const isOvernight = start > stop;
  const isQuiet = isOvernight
    ? minute >= start || minute < stop
    : minute >= start && minute < stop;
  if (!isQuiet) {
    return null;
  }
  const end = new Date(now);
  end.setHours(0, stop, 0, 0);
  if (isOvernight && minute >= start) {
    end.setDate(end.getDate() + 1);
  }
  // The hour that the clock repeats in autumn can put the end in the past.
  return Math.max(end.getTime(), now + 1);
};
