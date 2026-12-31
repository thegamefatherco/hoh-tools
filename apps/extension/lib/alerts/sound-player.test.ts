import { expect, test } from "bun:test";

import { isPlaySoundMessage, playSoundMessage } from "./sound-player";

const DATA_URL = "data:audio/wav;base64,AAAA";

test("accepts the background's own message", () => {
  expect(isPlaySoundMessage(playSoundMessage(DATA_URL, 40))).toBe(true);
});

test("ignores other messages and sounds from elsewhere", () => {
  for (const message of [
    null,
    "play-alert-sound",
    { dataUrl: DATA_URL, type: "player" },
    { type: "play-alert-sound" },
    playSoundMessage("https://example.com/sound.mp3", 40),
    playSoundMessage(DATA_URL, 101),
    playSoundMessage(DATA_URL, -1),
    playSoundMessage(DATA_URL, Number.NaN),
    { dataUrl: DATA_URL, type: "play-alert-sound" },
  ]) {
    expect(isPlaySoundMessage(message)).toBe(false);
  }
});
