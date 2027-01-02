import { useSyncExternalStore } from "react";

const MOBILE_QUERY = "(max-width: 767px)";

const subscribe = (onChange: () => void): (() => void) => {
  const query = matchMedia(MOBILE_QUERY);
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
};

const isNarrow = (): boolean => matchMedia(MOBILE_QUERY).matches;

const isNarrowOnServer = (): boolean => false;

/** Whether the window is narrower than Tailwind's `md`. */
export const useIsMobile = (): boolean =>
  useSyncExternalStore(subscribe, isNarrow, isNarrowOnServer);
