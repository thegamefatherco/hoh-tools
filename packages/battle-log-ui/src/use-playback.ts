import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

/** Plays a recording: a clock that runs, stops and jumps. */

export const SPEEDS = [0.5, 1, 2, 4] as const;
/** The controls follow the clock this often; the battlefield is drawn with every frame. */
const SHOW_EVERY_MS = 100;

export interface Playback {
  /** The moment the controls show, in milliseconds. */
  at: number;
  /** The exact moment, for who draws. */
  clock: RefObject<number>;
  isPlaying: boolean;
  seek: (at: number) => void;
  setSpeed: (speed: number) => void;
  speed: number;
  toggle: () => void;
}

export const usePlayback = (
  duration: number,
  /** Draws the moment of the clock. */
  onFrame: (at: number) => void
): Playback => {
  const clock = useRef(0);
  const [at, setAt] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    let frame = 0;
    let last = performance.now();
    let shown = last;
    const step = (now: number): void => {
      // A tab that was hidden goes on where it was.
      const passed = Math.min(now - last, SHOW_EVERY_MS);
      last = now;
      clock.current = Math.min(duration, clock.current + passed * speed);
      onFrame(clock.current);
      const isOver = clock.current >= duration;
      if (isOver || now - shown >= SHOW_EVERY_MS) {
        shown = now;
        setAt(clock.current);
      }
      if (isOver) {
        setIsPlaying(false);
      } else {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [duration, isPlaying, onFrame, speed]);

  const seek = useCallback(
    (next: number): void => {
      clock.current = Math.min(duration, Math.max(0, next));
      setAt(clock.current);
      onFrame(clock.current);
    },
    [duration, onFrame]
  );

  const toggle = (): void => {
    if (!isPlaying && clock.current >= duration) {
      seek(0);
    }
    setIsPlaying(!isPlaying);
  };

  return { at, clock, isPlaying, seek, setSpeed, speed, toggle };
};
