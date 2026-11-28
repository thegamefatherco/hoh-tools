import { createEngine } from "@hoh-tools/city-layout/engine";
import type { RunCallbacks } from "@hoh-tools/city-layout/engine";
import { GpuUnavailableError, runGpuSearch } from "@hoh-tools/city-layout/gpu";
import type { Layout } from "@hoh-tools/city-layout/input";
import { ACTIVE_MS, restMs, sleep } from "@hoh-tools/city-layout/timing";

import type { OptimizerMessage, OptimizerRequest } from "./optimizer-protocol";

const send = (message: OptimizerMessage): void => {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker has no target origin
  globalThis.postMessage(message);
};

const callbacks: RunCallbacks = {
  onBest: (best) => {
    send({ layout: best, type: "best" });
  },
  onProgress: ({ fraction }) => {
    send({ fraction, type: "progress" });
  },
};

/** The CPU search, in slices with rests between them when `duty` < 1. */
const runCpu = async (request: OptimizerRequest): Promise<Layout> => {
  const search = createEngine(request.input).start(callbacks);
  const rest = restMs(request.duty);
  const slice = rest === 0 ? Infinity : ACTIVE_MS;
  while (search.step(slice)) {
    // oxlint-disable-next-line no-await-in-loop -- the rests between slices are the point
    await sleep(rest);
  }
  return search.result();
};

const runRequest = async (request: OptimizerRequest): Promise<Layout> => {
  if (request.backend === "gpu") {
    try {
      return await runGpuSearch(request.input, {
        ...callbacks,
        chains: request.chains,
        duty: request.duty,
        onStart: () => {
          send({ backend: "gpu", type: "backend" });
        },
        onWarning: (message) => {
          send({ message, type: "warning" });
        },
      });
    } catch (error) {
      if (!(error instanceof GpuUnavailableError)) {
        throw error;
      }
      send({ backend: "cpu", reason: error.message, type: "backend" });
      return runCpu(request);
    }
  }
  send({ backend: "cpu", type: "backend" });
  return runCpu(request);
};

/**
 * Runs one optimizer search per message posted to the current worker, streaming progress
 * and the best layout so far. Each app starts it from a worker script its own bundler
 * emits, so the script always shares the page's origin.
 */
export const serveOptimizerRequests = (): void => {
  globalThis.addEventListener(
    "message",
    async (event: MessageEvent<OptimizerRequest>) => {
      try {
        const layout = await runRequest(event.data);
        send({ layout, type: "done" });
      } catch (error) {
        send({
          message: error instanceof Error ? error.message : String(error),
          type: "error",
        });
      }
    }
  );
};
