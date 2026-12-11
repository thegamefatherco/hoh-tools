import { createEngine } from "../engine.ts";
import type { RunCallbacks } from "../engine.ts";
import type { EngineInput, Layout } from "../input.ts";
import { scoreLayout, unplacedPenalty } from "../scoring.ts";
import { restMs, sleep } from "../timing.ts";
import { isValidLayout } from "../validate.ts";
import { ANNEAL_WGSL } from "./anneal-wgsl.ts";
import { MAX_COORD, packLayout, packProblem, unpackLayout } from "./pack.ts";
import type { PackedProblem } from "./pack.ts";

/** WebGPU is missing or failed before the search started: run on the CPU instead. */
export class GpuUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GpuUnavailableError";
  }
}

export interface GpuSearchOptions extends RunCallbacks {
  /** Parallel annealing chains; capped by what the GPU's buffers can hold. */
  chains: number;
  /** Share of the time the GPU works; it rests the remainder. */
  duty: number;
  now?: () => number;
  /** The GPU is set up and the search begins. */
  onStart?: () => void;
  /** The GPU failed mid-run; the search ends early with the best layout so far. */
  onWarning?: (message: string) => void;
}

// Must match the kernel (anneal-wgsl.ts).
const WORKGROUP = 64;
const CF_STRIDE = 20;
const CU_STRIDE = 4;
const CAL = 16;
const CAL_OFFSET = 4;
const BEST_SCORE = 3;
const PARAM_BYTES = 80;
const MODE_ANNEAL = 0;
const MODE_CALIBRATE = 1;
const MODE_REBUILD = 2;
const MODE_RESAMPLE = 3;
/** CU slot where a chain is told which chain's best layout to take over. */
const CU_SOURCE = 3;

// Same schedule constants as the CPU engine (§6.4).
const DEFAULT_LAMBDA = 0.25;
const LAMBDA_FLOOR = 0.01;
const CALIBRATION_SAMPLES = 300;
const CALIBRATION_PERCENTILE = 0.6;
const MAX_CALIBRATION_DISPATCHES = 8;
const WARM_TEMPERATURE_SCALE = 0.3;
const TEMPERATURE_RATIO = 2000;
const MIN_TEMPERATURE = 1e-6;
const RELOAD_AT = 0.75;
/**
 * Population annealing (Hukushima & Iba 2003): this often, the worst quarter of the chains
 * take over the best quarter's best layouts, so the effort gathers where the layouts are good.
 * In a CPU check with 16 short chains it beat independent chains; with only a few long
 * chains (the CPU workers) the loss of variety cost more than it gave.
 */
const RESAMPLE_EVERY = 0.1;
const RESAMPLE_SHARE = 0.25;
const MIN_RESAMPLE_CHAINS = 8;

const START_ITERATIONS = 16;
const MIN_ITERATIONS = 2;
const MAX_ITERATIONS = 8192;
/** A dispatch this long keeps the browser and the game tab responsive. */
const TARGET_DISPATCH_MS = 35;
const PROGRESS_MS = 300;
const BEST_MS = 1500;
/** Chains whose best layouts are re-scored exactly at the end. */
const TOP_CHAINS = 8;
const SEED_STRIDE = 7919;
const SEED_MIX = 0x9e_37_79_b9;
const BYTES = 4;
const ITERATION_DECAY = 0.5;

// WebGPU flag values (the spec's GPUBufferUsage / GPUMapMode), not typed as globals by TS.
const USAGE_MAP_READ = 0x1;
const USAGE_COPY_SRC = 0x4;
const USAGE_COPY_DST = 0x8;
const USAGE_UNIFORM = 0x40;
const USAGE_STORAGE = 0x80;
const MAP_READ = 0x1;

interface Gpu {
  device: GPUDevice;
  /** Set when the device is lost; the loop stops at the next dispatch. */
  lost: { reason: string | null };
}

const openDevice = async (duty: number): Promise<Gpu> => {
  const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
  if (!gpu) {
    throw new GpuUnavailableError("WebGPU is not available in this browser");
  }
  // Below full intensity, prefer the integrated GPU: it runs cooler.
  const adapter = await gpu.requestAdapter({
    powerPreference: duty < 1 ? "low-power" : "high-performance",
  });
  if (!adapter) {
    throw new GpuUnavailableError("No WebGPU adapter is available");
  }
  const device = await adapter.requestDevice({
    requiredLimits: {
      maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
    },
  });
  const lost: Gpu["lost"] = { reason: null };
  // oxlint-disable-next-line promise/prefer-await-to-then -- runs whenever the device goes away
  device.lost.then((info) => {
    lost.reason = info.message || "The GPU device was lost";
  });
  return { device, lost };
};

/** As many chains as asked for, within the GPU's buffer limit. */
const chainCap = (
  device: GPUDevice,
  problem: PackedProblem,
  wanted: number
): number => {
  const limit = device.limits.maxStorageBufferBindingSize;
  const { count, words } = problem.counts;
  const perChain = Math.max(words, 2 * count, CF_STRIDE) * BYTES;
  return Math.max(1, Math.min(wanted, Math.floor(limit / perChain)));
};

const seedWords = (seed: number, chains: number): Uint32Array => {
  const words = new Uint32Array(chains * CU_STRIDE);
  for (let chain = 0; chain < chains; chain += 1) {
    // A distinct non-zero seed per chain; the typed array wraps it to 32 bits.
    words[chain * CU_STRIDE] =
      Math.imul(seed + chain * SEED_STRIDE, SEED_MIX) || 1;
  }
  return words;
};

const percentile = (values: number[], share: number): number => {
  const sorted = values.toSorted((left, right) => left - right);
  return sorted[Math.floor(sorted.length * share)] ?? 0;
};

// The orchestration is one sequence of GPU steps; splitting it would scatter the state.
// oxlint-disable-next-line max-lines-per-function, max-statements, complexity
export const runGpuSearch = async (
  input: EngineInput,
  options: GpuSearchOptions
): Promise<Layout> => {
  const now = options.now ?? Date.now;
  if (input.W > MAX_COORD || input.H > MAX_COORD) {
    throw new GpuUnavailableError("The city is too large for the GPU search");
  }
  const start = createEngine(input).initial();
  const problem = packProblem(input, start);
  const { counts } = problem;
  const hasWork =
    counts.movableCount > 0 &&
    (counts.producerCount > 0 || start.placed.some((placed) => !placed));

  let gpu: Gpu;
  let pipeline: GPUComputePipeline;
  try {
    gpu = await openDevice(options.duty);
    const module = gpu.device.createShaderModule({ code: ANNEAL_WGSL });
    pipeline = await gpu.device.createComputePipelineAsync({
      compute: { entryPoint: "main", module },
      layout: "auto",
    });
  } catch (error) {
    if (error instanceof GpuUnavailableError) {
      throw error;
    }
    throw new GpuUnavailableError(
      `WebGPU could not start: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  const { device, lost } = gpu;
  const chains = chainCap(device, problem, options.chains);
  const { count } = counts;
  const startWords = packLayout(start);

  const storage = (data: ArrayBufferView | number, extra = 0): GPUBuffer => {
    const size = typeof data === "number" ? data : data.byteLength;
    const buffer = device.createBuffer({
      mappedAtCreation: typeof data !== "number",
      size: Math.max(BYTES, size),
      usage:
        // oxlint-disable-next-line no-bitwise -- GPU usage flags combine as bits
        USAGE_STORAGE | USAGE_COPY_SRC | USAGE_COPY_DST | extra,
    });
    if (typeof data !== "number") {
      const target = new Uint8Array(buffer.getMappedRange());
      target.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      buffer.unmap();
    }
    return buffer;
  };

  // Every chain starts from the CPU's greedy layout, in both its current and best slots.
  const positions = new Uint32Array(2 * chains * count);
  for (let slot = 0; slot < 2 * chains; slot += 1) {
    positions.set(startWords, slot * count);
  }
  const chainInts = seedWords(input.opts.seed || 1, chains);
  for (let chain = 0; chain < chains; chain += 1) {
    chainInts[chain * CU_STRIDE + 1] = count;
  }

  const params = device.createBuffer({
    size: PARAM_BYTES,
    // oxlint-disable-next-line no-bitwise -- GPU usage flags combine as bits
    usage: USAGE_UNIFORM | USAGE_COPY_DST,
  });
  const ints = storage(problem.ints);
  const floats = storage(problem.floats);
  const occupancy = storage(chains * counts.words * BYTES);
  const pos = storage(positions);
  const happiness = storage(chains * count * BYTES);
  const chainFloats = storage(chains * CF_STRIDE * BYTES);
  const chainState = storage(chainInts);
  const buffers = [
    params,
    ints,
    floats,
    occupancy,
    pos,
    happiness,
    chainFloats,
    chainState,
  ];
  const bindGroup = device.createBindGroup({
    entries: buffers.map((buffer, binding) => ({
      binding,
      resource: { buffer },
    })),
    layout: pipeline.getBindGroupLayout(0),
  });

  const penalty = unplacedPenalty(input.totalW);
  const writeParams = (
    mode: number,
    iterations: number,
    lambda: number,
    temperature: number
  ): void => {
    const data = new ArrayBuffer(PARAM_BYTES);
    const u = new Uint32Array(data);
    const f = new Float32Array(data);
    u.set([
      counts.W,
      counts.H,
      count,
      chains,
      iterations,
      input.opts.tiered ? 1 : 0,
      input.opts.rotate ? 1 : 0,
      input.opts.areaInside ? 1 : 0,
      counts.staticCount,
      counts.cultureCount,
      counts.producerCount,
      counts.movableCount,
      mode,
      counts.words,
    ]);
    f.set([penalty, lambda, temperature], 16);
    device.queue.writeBuffer(params, 0, data);
  };

  const dispatch = async (): Promise<number> => {
    const began = now();
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(chains / WORKGROUP));
    pass.end();
    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();
    return now() - began;
  };

  /** Copies `ranges` ([offset, bytes]) of `source` out of the GPU. */
  const read = async (
    source: GPUBuffer,
    ranges: readonly [number, number][]
  ): Promise<Uint8Array> => {
    const total = ranges.reduce((sum, [, size]) => sum + size, 0);
    const staging = device.createBuffer({
      size: total,
      // oxlint-disable-next-line no-bitwise -- GPU usage flags combine as bits
      usage: USAGE_MAP_READ | USAGE_COPY_DST,
    });
    const encoder = device.createCommandEncoder();
    let at = 0;
    for (const [offset, size] of ranges) {
      encoder.copyBufferToBuffer(source, offset, staging, at, size);
      at += size;
    }
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(MAP_READ);
    // Copy out before unmapping: unmap detaches the mapped range.
    const bytes = new Uint8Array(total);
    bytes.set(new Uint8Array(staging.getMappedRange()));
    staging.unmap();
    staging.destroy();
    return bytes;
  };

  const readChainFloats = async (): Promise<Float32Array> => {
    const bytes = await read(chainFloats, [[0, chains * CF_STRIDE * BYTES]]);
    return new Float32Array(bytes.buffer);
  };

  /** The population step: the worst chains restart from the best chains' best layouts. */
  const resample = async (): Promise<void> => {
    const floatsNow = await readChainFloats();
    const ranked = Array.from({ length: chains }, (_, chain) => chain).toSorted(
      (left, right) =>
        floatsNow[right * CF_STRIDE + BEST_SCORE] -
        floatsNow[left * CF_STRIDE + BEST_SCORE]
    );
    const moved = Math.floor(chains * RESAMPLE_SHARE);
    const source = new Uint32Array(1);
    for (let k = 0; k < moved; k += 1) {
      // Stored as chain + 1: 0 means "keep your own". writeBuffer copies the data at once.
      source[0] = ranked[k] + 1;
      device.queue.writeBuffer(
        chainState,
        (ranked[chains - 1 - k] * CU_STRIDE + CU_SOURCE) * BYTES,
        source
      );
    }
    writeParams(MODE_RESAMPLE, 0, 0, 0);
    await dispatch();
  };

  const startScore = scoreLayout(input, start);
  let best: Layout = start;
  let bestScore = startScore;

  /** Re-scores the best layouts of the top chains exactly; keeps the best valid one. */
  const collectBest = async (): Promise<boolean> => {
    const floatsNow = await readChainFloats();
    const top = Array.from({ length: chains }, (_, chain) => chain)
      .toSorted(
        (left, right) =>
          floatsNow[right * CF_STRIDE + BEST_SCORE] -
          floatsNow[left * CF_STRIDE + BEST_SCORE]
      )
      .slice(0, TOP_CHAINS);
    const bytes = await read(
      pos,
      top.map((chain) => [(chains + chain) * count * BYTES, count * BYTES])
    );
    const words = new Uint32Array(bytes.buffer);
    let improved = false;
    for (let slot = 0; slot < top.length; slot += 1) {
      const layout = unpackLayout(
        words.subarray(slot * count, (slot + 1) * count)
      );
      if (isValidLayout(input, layout)) {
        const score = scoreLayout(input, layout);
        if (score > bestScore) {
          bestScore = score;
          best = layout;
          improved = true;
        }
      }
    }
    return improved;
  };

  const cleanUp = (): void => {
    for (const buffer of buffers) {
      buffer.destroy();
    }
    device.destroy();
  };

  options.onStart?.();
  if (!hasWork) {
    cleanUp();
    return start;
  }

  const started = now();
  const { timeMs } = input.opts;
  const rest = (activeMs: number): Promise<void> =>
    sleep(restMs(options.duty, activeMs));
  const initialLambda = input.opts.tiered ? DEFAULT_LAMBDA : 0;
  let iterations = START_ITERATIONS;
  let totalIterations = 0;
  let lastProgress = started;
  let lastBest = started;
  let running = false;

  const tune = (elapsed: number): void => {
    const scaled = iterations * (TARGET_DISPATCH_MS / Math.max(1, elapsed));
    // Grow gently, shrink at once: a slow dispatch stalls the whole browser.
    const next =
      scaled > iterations
        ? iterations + (scaled - iterations) * ITERATION_DECAY
        : scaled;
    iterations = Math.round(
      Math.min(MAX_ITERATIONS, Math.max(MIN_ITERATIONS, next))
    );
  };

  try {
    writeParams(MODE_REBUILD, 0, initialLambda, 0);
    await dispatch();
    running = true;

    // Calibration (§6.4): sample |Δ| at ~zero temperature, then T0 = 60th percentile.
    const samples: number[] = [];
    for (
      let round = 0;
      round < MAX_CALIBRATION_DISPATCHES &&
      samples.length < CALIBRATION_SAMPLES;
      round += 1
    ) {
      writeParams(MODE_CALIBRATE, iterations, initialLambda, 0);
      // oxlint-disable-next-line no-await-in-loop -- each round depends on the last
      const elapsed = await dispatch();
      totalIterations += iterations * chains;
      tune(elapsed);
      // oxlint-disable-next-line no-await-in-loop -- each round depends on the last
      const floatsNow = await readChainFloats();
      samples.length = 0;
      for (let chain = 0; chain < chains; chain += 1) {
        for (let k = 0; k < CAL; k += 1) {
          const sample = floatsNow[chain * CF_STRIDE + CAL_OFFSET + k];
          if (sample > 0) {
            samples.push(sample);
          }
        }
      }
      // oxlint-disable-next-line no-await-in-loop -- the duty cycle rests between dispatches
      await rest(elapsed);
    }
    const scale = input.init ? WARM_TEMPERATURE_SCALE : 1;
    const t0 =
      (percentile(samples, CALIBRATION_PERCENTILE) || MIN_TEMPERATURE) * scale;
    const tEnd = t0 / TEMPERATURE_RATIO;

    let reloaded = false;
    let nextResample = RESAMPLE_EVERY;
    while (lost.reason === null) {
      const time = now();
      const fraction = (time - started) / timeMs;
      if (fraction >= 1) {
        break;
      }
      if (!reloaded && fraction > RELOAD_AT) {
        reloaded = true;
        writeParams(MODE_REBUILD, 0, 0, 0);
        // oxlint-disable-next-line no-await-in-loop -- the reload must land before annealing on
        await dispatch();
      }
      if (fraction >= nextResample) {
        nextResample += RESAMPLE_EVERY;
        if (chains >= MIN_RESAMPLE_CHAINS) {
          // oxlint-disable-next-line no-await-in-loop -- the resample must land before annealing on
          await resample();
        }
      }
      const lambda = input.opts.tiered
        ? initialLambda * (1 - fraction) + LAMBDA_FLOOR
        : 0;
      writeParams(
        MODE_ANNEAL,
        iterations,
        lambda,
        t0 * (tEnd / t0) ** fraction
      );
      // oxlint-disable-next-line no-await-in-loop -- dispatches run one after another
      const elapsed = await dispatch();
      totalIterations += iterations * chains;
      tune(elapsed);
      if (time - lastBest > BEST_MS && options.onBest) {
        lastBest = time;
        // oxlint-disable-next-line no-await-in-loop -- a preview every 1.5 s
        if (await collectBest()) {
          options.onBest(best);
        }
      }
      if (time - lastProgress > PROGRESS_MS && options.onProgress) {
        lastProgress = time;
        options.onProgress({
          best: bestScore,
          current: bestScore,
          fraction,
          iterations: totalIterations,
          unplaced: best.placed.filter((placed) => !placed).length,
        });
      }
      // oxlint-disable-next-line no-await-in-loop -- the duty cycle rests between dispatches
      await rest(elapsed);
    }
    if (lost.reason === null) {
      await collectBest();
    } else {
      options.onWarning?.(lost.reason);
    }
  } catch (error) {
    if (!running) {
      cleanUp();
      throw new GpuUnavailableError(
        `The GPU search failed to start: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    // A failure mid-run keeps the best layout collected so far.
    options.onWarning?.(
      `The GPU search stopped early: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  cleanUp();
  return best;
};
