import { describe, expect, test } from "bun:test";

import { intensityHint, profileFor } from "./intensity";

describe("intensity profiles", () => {
  test("maximum uses every available worker without resting", () => {
    expect(profileFor("max", 16)).toEqual({
      chains: 4096,
      duty: 1,
      workers: 4,
    });
  });

  test("lower levels use fewer workers and rest more", () => {
    expect(profileFor("balanced", 16)).toEqual({
      chains: 2048,
      duty: 0.75,
      workers: 2,
    });
    expect(profileFor("light", 16)).toEqual({
      chains: 1024,
      duty: 0.5,
      workers: 1,
    });
    expect(profileFor("minimal", 16)).toEqual({
      chains: 512,
      duty: 0.25,
      workers: 1,
    });
  });

  test("never more workers than the machine allows", () => {
    expect(profileFor("balanced", 2).workers).toBe(1);
    expect(profileFor("max").workers).toBe(1);
  });

  test("hints describe what runs", () => {
    expect(intensityHint("balanced", "cpu")).toBe(
      "Up to 2 workers, resting a quarter of the time."
    );
    expect(intensityHint("light", "cpu")).toBe(
      "1 worker, resting half of the time."
    );
    expect(intensityHint("max", "cpu")).toContain("up to 4");
    expect(intensityHint("balanced", "gpu")).toBe(
      "2048 GPU chains, resting a quarter of the time."
    );
  });
});
