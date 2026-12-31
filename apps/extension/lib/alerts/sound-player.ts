import { MAX_VOLUME } from "./settings";

const PLAY_SOUND = "play-alert-sound";

/** What the background sends to the offscreen page. */
export interface PlaySoundMessage {
  dataUrl: string;
  type: typeof PLAY_SOUND;
  /** In percent. */
  volume: number;
}

export const playSoundMessage = (
  dataUrl: string,
  volume: number
): PlaySoundMessage => ({
  dataUrl,
  type: PLAY_SOUND,
  volume,
});

export const isPlaySoundMessage = (
  message: unknown
): message is PlaySoundMessage =>
  typeof message === "object" &&
  message !== null &&
  "type" in message &&
  message.type === PLAY_SOUND &&
  "dataUrl" in message &&
  typeof message.dataUrl === "string" &&
  message.dataUrl.startsWith("data:") &&
  "volume" in message &&
  typeof message.volume === "number" &&
  message.volume >= 0 &&
  message.volume <= MAX_VOLUME;

/** Resolves to whether the sound started. Needs a page: service workers can't play audio. */
export const playAudio = async (
  dataUrl: string,
  /** In percent. */
  volume: number
): Promise<boolean> => {
  try {
    const audio = new Audio(dataUrl);
    audio.volume = volume / MAX_VOLUME;
    await audio.play();
    return true;
  } catch (error) {
    console.error("[hoh-tools] Could not play a sound", error);
    return false;
  }
};

/** Plays what the background asks for. Runs in the offscreen page. */
export const listenForSounds = (): void => {
  browser.runtime.onMessage.addListener(
    (message: unknown, sender: { id?: string; tab?: unknown }) => {
      // Messages from a tab may come from the game page, through entrypoints/content.ts.
      const isOurs =
        sender.id === browser.runtime.id && sender.tab === undefined;
      // `undefined` leaves other messages to other listeners.
      return isOurs && isPlaySoundMessage(message)
        ? playAudio(message.dataUrl, message.volume)
        : undefined;
    }
  );
};
