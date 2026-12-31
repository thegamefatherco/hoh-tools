import { useEffect, useState } from "react";
import type { WxtStorageItem } from "wxt/utils/storage";

/** A stored value kept in step with storage; `undefined` until it has loaded. */
export const useStorageItem = <T>(
  item: WxtStorageItem<T, Record<string, unknown>>
): T | undefined => {
  const [value, setValue] = useState<T>();

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const stored = await item.getValue();
        if (isActive) {
          setValue(() => stored);
        }
      } catch (error) {
        console.error(`[hoh-tools] Could not read ${item.key}`, error);
      }
    };
    void load();
    const unwatch = item.watch((next) => {
      setValue(() => next);
    });
    return () => {
      isActive = false;
      unwatch();
    };
  }, [item]);

  return value;
};
