/** Tells the player that something was not saved. */
export type Notify = (failure: string) => void;

/**
 * Waits for a change to be saved and says so when it wasn't: what is on screen goes back to how it
 * was, which is easy to miss. A change can fail by throwing or by resolving to false.
 */
export const createSaveReporter =
  (notify: Notify) =>
  async (save: Promise<unknown>, failure: string): Promise<boolean> => {
    try {
      if ((await save) !== false) {
        return true;
      }
    } catch (error) {
      console.error(`[hoh-tools] ${failure}`, error);
    }
    notify(failure);
    return false;
  };
