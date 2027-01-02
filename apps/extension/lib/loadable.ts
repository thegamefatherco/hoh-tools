/** Something read from storage: a failed read must not pass for an empty one. */
export type Loadable<T> =
  | { status: "failed" }
  | { status: "loading" }
  | { status: "ready"; value: T };

/** A stored value, how to read it and how to hear of its changes. Define it outside components. */
export interface StoredSource<T> {
  /** What it is, for the log: "the equipment". */
  label: string;
  read: () => Promise<T>;
  /** Calls `onValue` with each new value, or `onStale` when it has to be read again. */
  watch: (onValue: (value: T) => void, onStale: () => void) => () => void;
}

/**
 * Reads a source and follows its changes until the returned function is called. Once there is a
 * value it stays, even if a later read fails.
 */
export const followSource = <T>(
  { label, read, watch }: StoredSource<T>,
  onState: (state: Loadable<T>) => void
): (() => void) => {
  let isActive = true;
  let hasValue = false;
  const show = (value: T): void => {
    if (isActive) {
      hasValue = true;
      onState({ status: "ready", value });
    }
  };
  const load = async (): Promise<void> => {
    try {
      show(await read());
    } catch (error) {
      console.error(`[hoh-tools] Could not read ${label}`, error);
      if (isActive && !hasValue) {
        onState({ status: "failed" });
      }
    }
  };
  void load();
  const unwatch = watch(show, () => {
    void load();
  });
  return () => {
    isActive = false;
    unwatch();
  };
};

/** One state for several: failed if any failed, ready once all are. */
export const joinLoadables = <T extends Record<string, unknown>>(parts: {
  [Key in keyof T]: Loadable<T[Key]>;
}): Loadable<T> => {
  const entries = Object.entries(parts) as [keyof T, Loadable<T[keyof T]>][];
  if (entries.some(([, { status }]) => status === "failed")) {
    return { status: "failed" };
  }
  const values: Partial<T> = {};
  for (const [key, part] of entries) {
    if (part.status !== "ready") {
      return { status: "loading" };
    }
    values[key] = part.value;
  }
  return { status: "ready", value: values as T };
};
