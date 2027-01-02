import type { WxtStorageItem } from "wxt/utils/storage";

import type { StoredSource } from "@/lib/loadable";

import { useStored } from "./use-stored";
import type { Stored } from "./use-stored";

type Item<T> = WxtStorageItem<T, Record<string, unknown>>;

/** By item, so that each keeps one source however often a component renders. */
const sources = new WeakMap<object, StoredSource<unknown>>();

const sourceOf = <T>(item: Item<T>): StoredSource<T> => {
  const known = sources.get(item) as StoredSource<T> | undefined;
  if (known !== undefined) {
    return known;
  }
  const source: StoredSource<T> = {
    label: item.key,
    read: async () => await item.getValue(),
    watch: (onValue) => item.watch(onValue),
  };
  sources.set(item, source as StoredSource<unknown>);
  return source;
};

/** A stored value kept in step with storage. */
export const useStorageItem = <T>(item: Item<T>): Stored<T> =>
  useStored(sourceOf(item));
