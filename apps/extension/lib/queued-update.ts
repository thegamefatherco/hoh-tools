/** The part of a WXT storage item a queued update needs. */
export interface UpdatableItem<T> {
  getValue: () => Promise<T>;
  setValue: (value: T) => Promise<void>;
}

/** Turns the stored value into the next one; returning the same value writes nothing. */
export type Updater<T> = (current: T) => T;

/**
 * Serializes read-modify-write updates of one storage item. Writes arrive in bursts: without a
 * queue, two updates read the same value and the second overwrites the first. A failed update is
 * logged and doesn't block the next one. Resolves to whether the update was saved.
 */
export const createQueuedUpdater = <T>(
  item: UpdatableItem<T>,
  label: string
): ((update: Updater<T>) => Promise<boolean>) => {
  let pending: Promise<boolean> = Promise.resolve(true);

  const run = async (
    previous: Promise<boolean>,
    update: Updater<T>
  ): Promise<boolean> => {
    await previous;
    try {
      const current = await item.getValue();
      const next = update(current);
      if (next !== current) {
        await item.setValue(next);
      }
      return true;
    } catch (error) {
      console.error(`[hoh-tools] Could not update ${label}`, error);
      return false;
    }
  };

  return async (update) => {
    pending = run(pending, update);
    return await pending;
  };
};
