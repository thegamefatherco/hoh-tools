import { useEffect, useState } from "react";

const MS_PER_MINUTE = 60_000;

/** The current time, updated every minute unless told otherwise; it stands still while the page is hidden. */
export const useNow = (intervalMs = MS_PER_MINUTE): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = (): void => {
      setNow(Date.now());
    };
    const start = (): void => {
      clearInterval(timer);
      timer = document.hidden ? undefined : setInterval(tick, intervalMs);
    };
    const onVisibilityChange = (): void => {
      if (!document.hidden) {
        tick();
      }
      start();
    };
    start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [intervalMs]);
  return now;
};
