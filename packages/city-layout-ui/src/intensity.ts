import type { Options } from "@hoh-tools/city-layout/setup";

import { workerCount } from "./optimizer-client";

export type Intensity = Options["intensity"];

/** What one intensity level asks of the machine. */
export interface IntensityProfile {
  /** GPU mode: parallel annealing chains. */
  chains: number;
  /** Share of the time a search works; it rests the remainder (1 = never rests). */
  duty: number;
  /** CPU mode: parallel search workers. */
  workers: number;
}

interface Level {
  chains: number;
  duty: number;
  label: string;
  /** How much it rests, for the hint under the setting. */
  rest: string;
  /** Cap on CPU workers; null means all of `workerCount`. */
  maxWorkers: number | null;
}

const LEVELS: Record<Intensity, Level> = {
  balanced: {
    chains: 2048,
    duty: 0.75,
    label: "Balanced",
    maxWorkers: 2,
    rest: "resting a quarter of the time.",
  },
  light: {
    chains: 1024,
    duty: 0.5,
    label: "Light",
    maxWorkers: 1,
    rest: "resting half of the time.",
  },
  max: {
    chains: 4096,
    duty: 1,
    label: "Maximum",
    maxWorkers: null,
    rest: "flat out. Fastest, and the hottest.",
  },
  minimal: {
    chains: 512,
    duty: 0.25,
    label: "Minimal",
    maxWorkers: 1,
    rest: "resting three quarters of the time. Coolest.",
  },
};

export const intensityLabel = (intensity: Intensity): string =>
  LEVELS[intensity].label;

/** What an intensity does, e.g. "Up to 2 workers, resting a quarter of the time." */
export const intensityHint = (
  intensity: Intensity,
  backend: Options["backend"]
): string => {
  const level = LEVELS[intensity];
  if (backend === "gpu") {
    return `${level.chains} GPU chains, ${level.rest}`;
  }
  if (level.maxWorkers === null) {
    return `Every core it can use (up to ${workerCount(Infinity)}), ${level.rest}`;
  }
  const workers = `${level.maxWorkers} worker${level.maxWorkers === 1 ? "" : "s"}`;
  return `${level.maxWorkers > 1 ? "Up to " : ""}${workers}, ${level.rest}`;
};

/** Workers, duty cycle and GPU chains for an intensity on a machine with `cores` cores. */
export const profileFor = (
  intensity: Intensity,
  cores?: number
): IntensityProfile => {
  const level = LEVELS[intensity];
  const available = workerCount(cores);
  return {
    chains: level.chains,
    duty: level.duty,
    workers:
      level.maxWorkers === null
        ? available
        : Math.min(level.maxWorkers, available),
  };
};
