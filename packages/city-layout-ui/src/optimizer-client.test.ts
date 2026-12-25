import { describe, expect, test } from "bun:test";

import { buildInput } from "@hoh-tools/city-layout/input";
import type { Layout } from "@hoh-tools/city-layout/input";
import { defaultState } from "@hoh-tools/city-layout/setup";

import { startOptimizer, workerCount } from "./optimizer-client";
import type {
  OptimizerWorker,
  RunConfig,
  RunSummary,
} from "./optimizer-client";
import type { OptimizerMessage, OptimizerRequest } from "./optimizer-protocol";

interface FakeWorker extends OptimizerWorker {
  emit: (message: OptimizerMessage) => void;
  fail: (message: string) => void;
  isTerminated: boolean;
  received: OptimizerRequest[];
}

const createHarness = () => {
  const workers: FakeWorker[] = [];
  const createWorker = (): OptimizerWorker => {
    const listeners: {
      error?: (event: { message?: string }) => void;
      message?: (event: { data: OptimizerMessage }) => void;
    } = {};
    const worker: FakeWorker = {
      addEventListener: (
        type: "error" | "message",
        listener: (event: { data: OptimizerMessage; message?: string }) => void
      ) => {
        listeners[type] = listener as (event: object) => void;
      },
      emit: (message) => {
        listeners.message?.({ data: message });
      },
      fail: (message) => {
        listeners.error?.({ message });
      },
      isTerminated: false,
      postMessage: (request) => {
        worker.received.push(request);
      },
      received: [],
      terminate: () => {
        worker.isTerminated = true;
      },
    };
    workers.push(worker);
    return worker;
  };
  return { createWorker, workers };
};

// Two homes and a culture site on the Capital starting block.
const input = buildInput(
  "Capital",
  {
    inv: [
      { id: "LateGothicEra_Home_Average_3", qty: 2 },
      { id: "LateGothicEra_CultureSite_Premium_1", qty: 1 },
    ],
    result: null,
    unlocked: [],
    weights: {},
  },
  defaultState().opts
);
const BLOCK = 28;
const happyLayout: Layout = {
  placed: [1, 1, 1],
  px: [BLOCK, BLOCK + 3, BLOCK],
  py: [BLOCK, BLOCK, BLOCK + 3],
  rot: [0, 0, 0],
};
const farLayout: Layout = {
  placed: [1, 1, 1],
  px: [BLOCK, BLOCK + 10, BLOCK],
  py: [BLOCK, BLOCK + 10, BLOCK + 10],
  rot: [0, 0, 0],
};

const run = (workers: number, config: Partial<RunConfig> = {}) => {
  const harness = createHarness();
  const summaries: RunSummary[] = [];
  const fractions: number[] = [];
  const previews: Layout[] = [];
  let clock = 0;
  const handle = startOptimizer(
    harness.createWorker,
    input,
    { backend: "cpu", chains: 0, duty: 1, workers, ...config },
    {
      onDone: (summary) => summaries.push(summary),
      onPreview: (layout) => previews.push(layout),
      onProgress: (fraction) => fractions.push(fraction),
    },
    () => {
      clock += 1000;
      return clock;
    }
  );
  return { ...harness, fractions, handle, previews, summaries };
};

describe("optimizer client", () => {
  test("worker count is clamp(cores − 1, 1, 4)", () => {
    expect(workerCount(1)).toBe(1);
    expect(workerCount(4)).toBe(3);
    expect(workerCount(16)).toBe(4);
    expect(workerCount()).toBe(1);
  });

  test("every search gets its own seed", () => {
    const { workers } = run(3);
    const seeds = workers.map((worker) => worker.received[0].input.opts.seed);
    expect(new Set(seeds).size).toBe(3);
  });

  test("averages progress and picks the best layout by score", () => {
    const { workers, fractions, summaries } = run(2);
    workers[0].emit({ fraction: 0.5, type: "progress" });
    expect(fractions.at(-1)).toBe(0.25);
    workers[0].emit({ layout: farLayout, type: "done" });
    expect(summaries).toEqual([]);
    workers[1].emit({ layout: happyLayout, type: "done" });
    expect(summaries.length).toBe(1);
    expect(summaries[0].layout).toEqual(happyLayout);
    expect(summaries[0].stopped).toBe(false);
    expect(workers.every((worker) => worker.isTerminated)).toBe(true);
  });

  test("stop finishes with the best received so far", () => {
    const { workers, handle, previews, summaries } = run(2);
    workers[1].emit({ layout: farLayout, type: "best" });
    expect(previews).toEqual([farLayout]);
    handle.stop();
    expect(summaries[0].stopped).toBe(true);
    expect(summaries[0].layout).toEqual(farLayout);
    workers[0].emit({ layout: happyLayout, type: "done" });
    expect(summaries.length).toBe(1);
  });

  test("a failing worker still lets the run finish", () => {
    const { workers, summaries } = run(2);
    workers[0].fail("boom");
    workers[1].emit({ layout: happyLayout, type: "done" });
    expect(summaries[0].error).toBe("A search failed: boom");
    expect(summaries[0].layout).toEqual(happyLayout);
  });

  test("passes the duty cycle and backend to every search", () => {
    const { workers } = run(2, { duty: 0.5 });
    for (const worker of workers) {
      expect(worker.received[0].duty).toBe(0.5);
      expect(worker.received[0].backend).toBe("cpu");
    }
  });

  test("a GPU search that falls back is reported as CPU", () => {
    const { workers, summaries } = run(1, { backend: "gpu", chains: 512 });
    expect(workers[0].received[0].chains).toBe(512);
    workers[0].emit({
      backend: "cpu",
      reason: "WebGPU is not available",
      type: "backend",
    });
    workers[0].emit({ layout: happyLayout, type: "done" });
    expect(summaries[0].backend).toBe("cpu");
    expect(summaries[0].fallbackReason).toBe("WebGPU is not available");
  });

  test("a GPU search that runs on the GPU stays GPU", () => {
    const { workers, summaries } = run(1, { backend: "gpu", chains: 512 });
    workers[0].emit({ backend: "gpu", type: "backend" });
    workers[0].emit({ layout: happyLayout, type: "done" });
    expect(summaries[0].backend).toBe("gpu");
    expect(summaries[0].fallbackReason).toBeNull();
  });

  test("a warning is reported but the search still finishes", () => {
    const { workers, summaries } = run(1, { backend: "gpu", chains: 512 });
    workers[0].emit({ message: "The GPU stopped", type: "warning" });
    expect(summaries).toEqual([]);
    workers[0].emit({ layout: happyLayout, type: "done" });
    expect(summaries[0].error).toBe("The GPU stopped");
    expect(summaries[0].layout).toEqual(happyLayout);
  });

  test("cancel reports nothing", () => {
    const { workers, handle, summaries } = run(1);
    handle.cancel();
    workers[0].emit({ layout: happyLayout, type: "done" });
    expect(summaries).toEqual([]);
    expect(workers[0].isTerminated).toBe(true);
  });
});
