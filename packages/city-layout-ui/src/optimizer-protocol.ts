import type { EngineInput, Layout } from "@hoh-tools/city-layout/input";
import type { Options } from "@hoh-tools/city-layout/setup";

export type Backend = Options["backend"];

/** One search: the engine input, with its own seed (and warm start for run 1). */
export interface OptimizerRequest {
  /** Where to run; "gpu" falls back to the CPU when WebGPU is unavailable. */
  backend: Backend;
  /** GPU mode: parallel annealing chains. */
  chains: number;
  /** Share of the time the search works, (0, 1]; it rests the remainder. */
  duty: number;
  input: EngineInput;
}

export type OptimizerMessage =
  | { backend: Backend; reason?: string; type: "backend" }
  | { fraction: number; type: "progress" }
  | { layout: Layout; type: "best" }
  | { layout: Layout; type: "done" }
  | { message: string; type: "error" }
  /** Something went wrong but the search still finishes (e.g. the GPU stopped early). */
  | { message: string; type: "warning" };
