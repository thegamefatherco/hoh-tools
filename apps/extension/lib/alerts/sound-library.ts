import { createQueuedUpdater } from "../queued-update";
import { hasRoomFor, readSoundFile } from "./sound-file";
import type { AlertSound } from "./sound-file";
import { playAudio } from "./sound-player";
import { alertSettingsItem, alertSoundsItem } from "./storage";

export type SoundLibrary = Readonly<Record<string, AlertSound>>;

const NO_ROOM = "There is no room for more sounds. Delete one you don't use.";

const updateSounds = createQueuedUpdater(
  alertSoundsItem,
  "the sounds",
  "hoh-tools:alert-sounds"
);

/** Stores a file the player picked, or says why it can't be used. */
export const addSound = async (
  file: File
): Promise<{ id: string; sound: AlertSound } | { problem: string }> => {
  const result = await readSoundFile(file);
  if ("problem" in result) {
    return result;
  }
  const { sound } = result;
  const id = crypto.randomUUID();
  let fits = false;
  const isSaved = await updateSounds((sounds) => {
    fits = hasRoomFor(sounds, sound);
    return fits ? { ...sounds, [id]: sound } : sounds;
  });
  if (!isSaved) {
    return { problem: "Could not save the sound." };
  }
  return fits ? { id, sound } : { problem: NO_ROOM };
};

/** Lets the player hear a sound, as loud as an alert would play it. */
export const previewSound = async ({ dataUrl }: AlertSound): Promise<void> => {
  try {
    const { volume } = await alertSettingsItem.getValue();
    await playAudio(dataUrl, volume);
  } catch (error) {
    console.error("[hoh-tools] Could not read the volume", error);
  }
};

/** Alerts that used the sound go back to the browser's own: their id then finds nothing. */
export const deleteSound = async (id: string): Promise<void> => {
  await updateSounds((sounds) =>
    Object.fromEntries(Object.entries(sounds).filter(([key]) => key !== id))
  );
};
