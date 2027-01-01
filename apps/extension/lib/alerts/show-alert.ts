import { playSound } from "./play-sound";
import { alertSoundsItem } from "./storage";

/** Shows notifications with the player's sounds. Runs in the background. */

export interface Alert {
  /** A newer alert with the same id replaces this one. */
  id: string;
  message: string;
  /** One of the player's sounds; the browser's own without it, or once it is deleted. */
  soundId?: string;
  title: string;
}

/** Plays each sound once. Resolves to the ids of those that started. */
const playSounds = async (
  soundIds: ReadonlySet<string>,
  volume: number
): Promise<ReadonlySet<string>> => {
  const started = new Set<string>();
  if (soundIds.size === 0) {
    return started;
  }
  try {
    const sounds = await alertSoundsItem.getValue();
    await Promise.all(
      [...soundIds].map(async (id) => {
        const sound = sounds[id];
        // None when the player deleted it.
        if (sound !== undefined && (await playSound(sound.dataUrl, volume))) {
          started.add(id);
        }
      })
    );
  } catch (error) {
    console.error("[hoh-tools] Could not play the alerts' sounds", error);
  }
  return started;
};

const notify = async (
  { id, message, title }: Alert,
  hasOwnSound: boolean
): Promise<void> => {
  try {
    await browser.notifications.create(id, {
      iconUrl: browser.runtime.getURL("/icon/128.png"),
      message,
      title,
      type: "basic",
      // Only where offscreen pages exist (Chrome): Firefox doesn't document this option.
      ...(hasOwnSound && browser.offscreen !== undefined && { silent: true }),
    });
  } catch (error) {
    console.error("[hoh-tools] Could not show a notification", error);
  }
};

export const showAlerts = async (
  alerts: readonly Alert[],
  volume: number
): Promise<void> => {
  const soundIds = new Set(alerts.flatMap(({ soundId }) => soundId ?? []));
  // First, so an alert whose sound doesn't play still makes the browser's own.
  const started = await playSounds(soundIds, volume);
  await Promise.all(
    alerts.map((alert) => notify(alert, started.has(alert.soundId ?? "")))
  );
};
