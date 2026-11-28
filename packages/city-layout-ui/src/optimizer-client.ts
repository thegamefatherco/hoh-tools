import type { EngineInput, Layout } from "@hoh-tools/city-layout/input";
import { scoreLayout } from "@hoh-tools/city-layout/scoring";

import type {
  Backend,
  OptimizerMessage,
  OptimizerRequest,
} from "./optimizer-protocol";

/** The part of `Worker` the client uses, so tests can substitute a fake. */
export interface OptimizerWorker {
  addEventListener: {
    (
      type: "message",
      listener: (event: { data: OptimizerMessage }) => void
    ): void;
    (type: "error", listener: (event: { message?: string }) => void): void;
  };
  postMessage: (request: OptimizerRequest) => void;
  terminate: () => void;
}

/** How a run uses the machine (see `profileFor`). */
export interface RunConfig {
  backend: Backend;
  chains: number;
  duty: number;
  /** Parallel searches; GPU mode uses one, the GPU runs its chains in parallel. */
  workers: number;
}

export interface RunSummary {
  /** Where the searches actually ran: "cpu" when GPU mode fell back. */
  backend: Backend;
  /** Why GPU mode fell back to the CPU, if it did. */
  fallbackReason: string | null;
  elapsedMs: number;
  /** The best layout across searches, re-scored with the evaluator; null if none finished. */
  layout: Layout | null;
  stopped: boolean;
  workers: number;
  /** The last worker error, if any search failed. */
  error: string | null;
}

export interface RunCallbacks {
  /** A search reported where it runs (GPU mode may fall back to the CPU). */
  onBackend?: (backend: Backend, reason: string | null) => void;
  onDone: (summary: RunSummary) => void;
  /** Average fraction of the time budget used across searches. */
  onProgress: (fraction: number) => void;
  /** Best layout so far, for the live preview (throttled). */
  onPreview: (layout: Layout) => void;
}

export interface OptimizerRun {
  /** Stops all searches and finishes with the best layouts received so far. */
  stop: () => void;
  /** Stops all searches without reporting a result. */
  cancel: () => void;
}

const MAX_WORKERS = 4;
const PREVIEW_MS = 1200;
const SEED_STRIDE = 7919;
const SEED_MASK = 0x7f_ff_ff_ff;

/** N = clamp(cores − 1, 1, 4). */
export const workerCount = (cores?: number): number =>
  Math.max(1, Math.min(MAX_WORKERS, (cores ?? 2) - 1));

const seedFor = (base: number, index: number): number =>
  // oxlint-disable-next-line no-bitwise -- a positive 31-bit seed
  (base + index * SEED_STRIDE) & SEED_MASK || 1;

/** The candidate with the highest evaluator score. */
export const pickBest = (
  input: EngineInput,
  candidates: readonly (Layout | null)[]
): Layout | null => {
  let best: Layout | null = null;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    if (candidate !== null) {
      const score = scoreLayout(input, candidate);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  }
  return best;
};

/**
 * Runs `config.workers` independent seeded searches in parallel workers (§6.5). Run 1 starts
 * from `input.init` when given (Continue). Stop keeps the best layouts received so far; the
 * final pick re-scores every candidate with the evaluator.
 */
export const startOptimizer = (
  createWorker: () => OptimizerWorker,
  input: EngineInput,
  config: RunConfig,
  callbacks: RunCallbacks,
  now: () => number = Date.now
): OptimizerRun => {
  const count = config.workers;
  const started = now();
  let { backend } = config;
  let fallbackReason: string | null = null;
  const progress = Array.from({ length: count }, () => 0);
  const best: (Layout | null)[] = Array.from({ length: count }, () => null);
  const done = Array.from({ length: count }, () => false);
  const workers: OptimizerWorker[] = [];
  let finished = false;
  let lastPreview = 0;
  let error: string | null = null;
  if (input.init) {
    best[0] = input.init;
  }

  const terminate = (): void => {
    for (const worker of workers) {
      worker.terminate();
    }
  };

  const finish = (stopped: boolean): void => {
    if (finished) {
      return;
    }
    finished = true;
    terminate();
    callbacks.onDone({
      backend,
      elapsedMs: now() - started,
      error,
      fallbackReason,
      layout: pickBest(input, best),
      stopped,
      workers: count,
    });
  };

  const reportProgress = (): void => {
    const total = progress.reduce((sum, fraction) => sum + fraction, 0);
    callbacks.onProgress(total / count);
  };

  const complete = (index: number): void => {
    done[index] = true;
    progress[index] = 1;
    reportProgress();
    if (done.every(Boolean)) {
      finish(false);
    }
  };

  const handle = (index: number, message: OptimizerMessage): void => {
    if (finished) {
      return;
    }
    switch (message.type) {
      case "backend": {
        if (message.backend === "cpu" && config.backend === "gpu") {
          backend = "cpu";
          fallbackReason = message.reason ?? null;
        }
        callbacks.onBackend?.(message.backend, message.reason ?? null);
        break;
      }
      case "progress": {
        progress[index] = message.fraction;
        reportProgress();
        break;
      }
      case "best": {
        best[index] = message.layout;
        if (now() - lastPreview >= PREVIEW_MS) {
          lastPreview = now();
          const preview = pickBest(input, best);
          if (preview) {
            callbacks.onPreview(preview);
          }
        }
        break;
      }
      case "done": {
        best[index] = message.layout;
        complete(index);
        break;
      }
      case "error": {
        error = `A search failed: ${message.message}`;
        complete(index);
        break;
      }
      case "warning": {
        error = message.message;
        break;
      }
      default: {
        break;
      }
    }
  };

  const base = started;
  for (let index = 0; index < count; index += 1) {
    const worker = createWorker();
    workers.push(worker);
    worker.addEventListener("message", (event) => {
      handle(index, event.data);
    });
    worker.addEventListener("error", (event) => {
      handle(index, {
        message: event.message ?? "the optimizer stopped unexpectedly",
        type: "error",
      });
    });
    const request: OptimizerRequest = {
      backend: config.backend,
      chains: config.chains,
      duty: config.duty,
      input: {
        ...input,
        init: index === 0 ? input.init : undefined,
        opts: { ...input.opts, seed: seedFor(base, index) },
      },
    };
    try {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker has no target origin
      worker.postMessage(request);
    } catch (postError) {
      handle(index, {
        message:
          postError instanceof Error ? postError.message : String(postError),
        type: "error",
      });
    }
  }
  reportProgress();

  return {
    cancel: () => {
      finished = true;
      terminate();
    },
    stop: () => {
      finish(true);
    },
  };
};
