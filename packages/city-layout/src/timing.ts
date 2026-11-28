/** Work done in one go before a rest, when the duty cycle is below 1. */
export const ACTIVE_MS = 50;
/** The lowest duty cycle honoured, so a search always makes progress. */
const MIN_DUTY = 0.05;

/** Rest after `activeMs` of work so a search works `duty` of the time. */
export const restMs = (duty: number, activeMs = ACTIVE_MS): number => {
  const clamped = Math.min(1, Math.max(MIN_DUTY, duty));
  return (activeMs * (1 - clamped)) / clamped;
};

/** Resolves after `ms`, letting the thread idle (and cool) in between. */
export const sleep = (ms: number): Promise<void> =>
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in browsers
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
