/** One of the player's sounds. */
export interface AlertSound {
  /** The whole file, because extension storage only holds JSON. */
  dataUrl: string;
  name: string;
}

export type SoundFileResult = { problem: string } | { sound: AlertSound };

const BYTES_PER_MB = 1024 * 1024;
const MAX_MB = 1;
export const MAX_BYTES = MAX_MB * BYTES_PER_MB;
export const MAX_SECONDS = 30;
/** Browsers give extension storage about 10 MB: the rest is left for the other features. */
const MAX_LIBRARY_MB = 8;
export const MAX_LIBRARY_LENGTH = MAX_LIBRARY_MB * BYTES_PER_MB;

const NOT_PLAYABLE = "This browser can't play that file.";

export const sizeProblem = (bytes: number): string | null =>
  bytes > MAX_BYTES ? `Pick a file of ${MAX_MB} MB or less.` : null;

/** Endless streams have an infinite duration, and files without sound can have none. */
export const durationProblem = (seconds: number): string | null => {
  if (Number.isNaN(seconds) || seconds <= 0) {
    return NOT_PLAYABLE;
  }
  return seconds > MAX_SECONDS
    ? `Pick a sound of ${MAX_SECONDS} seconds or less.`
    : null;
};

/** Whether a sound still fits next to the stored ones. Data URLs are ASCII: a byte per character. */
export const hasRoomFor = (
  sounds: Readonly<Record<string, AlertSound>>,
  { dataUrl }: AlertSound
): boolean => {
  let { length } = dataUrl;
  for (const sound of Object.values(sounds)) {
    length += sound.dataUrl.length;
  }
  return length <= MAX_LIBRARY_LENGTH;
};

const readDataUrl = async (file: File): Promise<string> => {
  const { promise, reject, resolve } = Promise.withResolvers<string>();
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    resolve(String(reader.result));
  });
  reader.addEventListener("error", () => {
    reject(new Error(`Could not read ${file.name}`, { cause: reader.error }));
  });
  reader.readAsDataURL(file);
  return await promise;
};

/** The duration in seconds. Rejects when the browser can't play the file. */
const readDuration = async (dataUrl: string): Promise<number> => {
  const { promise, reject, resolve } = Promise.withResolvers<number>();
  const audio = new Audio();
  audio.addEventListener("loadedmetadata", () => {
    resolve(audio.duration);
  });
  audio.addEventListener("error", () => {
    reject(new Error("Not a playable file", { cause: audio.error }));
  });
  audio.preload = "metadata";
  audio.src = dataUrl;
  return await promise;
};

/** Reads a file the player picked, or says why it can't be used. */
export const readSoundFile = async (file: File): Promise<SoundFileResult> => {
  const tooLarge = sizeProblem(file.size);
  if (tooLarge !== null) {
    return { problem: tooLarge };
  }
  try {
    const dataUrl = await readDataUrl(file);
    const problem = durationProblem(await readDuration(dataUrl));
    return problem === null
      ? { sound: { dataUrl, name: file.name } }
      : { problem };
  } catch {
    return { problem: NOT_PLAYABLE };
  }
};
