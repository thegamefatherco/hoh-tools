import { playAudio, playSoundMessage } from "./sound-player";

const OFFSCREEN_PATH = "/offscreen.html";

/** Chrome closes the page after 30 seconds without sound, so it may be gone each time. */
const openOffscreenPage = async (): Promise<void> => {
  const pages = await browser.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
  });
  if (pages.length > 0) {
    return;
  }
  await browser.offscreen.createDocument({
    justification: "Plays the sounds the player chose for their alerts.",
    reasons: ["AUDIO_PLAYBACK"],
    url: OFFSCREEN_PATH,
  });
};

/** Set while the page is opening: Chrome allows only one, so sounds must not both create it. */
let opening: Promise<void> | null = null;

const ensureOffscreenPage = async (): Promise<void> => {
  opening ??= openOffscreenPage();
  try {
    await opening;
  } finally {
    opening = null;
  }
};

/** Plays a sound from the background. Resolves to whether it started. */
export const playSound = async (
  dataUrl: string,
  /** In percent. */
  volume: number
): Promise<boolean> => {
  // Firefox has no offscreen pages: its background is a page itself.
  if (browser.offscreen === undefined) {
    return await playAudio(dataUrl, volume);
  }
  try {
    await ensureOffscreenPage();
    const hasStarted: unknown = await browser.runtime.sendMessage(
      playSoundMessage(dataUrl, volume)
    );
    return hasStarted === true;
  } catch (error) {
    console.error("[hoh-tools] Could not reach the sound player", error);
    return false;
  }
};
