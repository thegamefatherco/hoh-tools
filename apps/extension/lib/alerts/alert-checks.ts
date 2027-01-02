import { alertId, serverOf } from "./alert-id";
import type { AlertFeature } from "./alert-id";

/**
 * The alarms of one feature: when to look for due alerts, and again when that failed. Each check
 * has a key, usually the server it is about.
 */

const RETRY_DELAY_MINUTES = 0.5;

export interface AlertChecks {
  /** Checks one key now; a failure is logged and tried again later. */
  check: (key: string) => Promise<void>;
  /** Checks every key: browsers can drop alarms when they close, and things finish meanwhile. */
  checkAll: () => Promise<void>;
  /** Listens for alarms. Call it while the background starts, before any `await`. */
  listen: () => void;
  /** Looks again in a moment, apart from the scheduled check. */
  retry: (key: string) => Promise<void>;
  /** Sets the next check of a key; null when there is nothing to wait for. */
  schedule: (key: string, at: number | null) => Promise<void>;
}

export const createAlertChecks = (
  feature: AlertFeature,
  /** In words, for the log: "the queues". */
  label: string,
  /** Shows what is due. Resolves to when to look again, or null; throws to be tried again. */
  run: (key: string) => Promise<number | null>,
  keys: () => Promise<readonly string[]>
): AlertChecks => {
  const retry = async (key: string): Promise<void> => {
    try {
      await browser.alarms.create(alertId(feature, key, "retry"), {
        delayInMinutes: RETRY_DELAY_MINUTES,
      });
    } catch (error) {
      console.error(
        `[hoh-tools] Could not schedule another check of ${label}`,
        error
      );
    }
  };

  const schedule = async (key: string, at: number | null): Promise<void> => {
    const name = alertId(feature, key);
    await (at === null
      ? browser.alarms.clear(name)
      : browser.alarms.create(name, { when: at }));
  };

  const check = async (key: string): Promise<void> => {
    try {
      await schedule(key, await run(key));
    } catch (error) {
      console.error(`[hoh-tools] Could not check ${label}`, error);
      await retry(key);
    }
  };

  const checkAll = async (): Promise<void> => {
    try {
      const all = await keys();
      await Promise.all(all.map(check));
    } catch (error) {
      console.error(`[hoh-tools] Could not read ${label}`, error);
    }
  };

  return {
    check,
    checkAll,
    listen: () => {
      browser.alarms.onAlarm.addListener(({ name }) => {
        const key = serverOf(feature, name);
        if (key !== null) {
          void check(key);
        }
      });
    },
    retry,
    schedule,
  };
};
