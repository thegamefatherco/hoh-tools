import { useEffect, useState } from "react";

const MS_PER_MINUTE = 60_000;

/** The current time, updated every minute. */
export const useNow = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, MS_PER_MINUTE);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
};
