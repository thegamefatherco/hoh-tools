/**
 * Benchmarks the CPU optimizer: several seeds per case and time budget, run in parallel
 * subprocesses, with the score spread, iterations per second and per-move statistics.
 *
 * Cases (all built from `fixtures/sample-setup.json`):
 *   loose   the sample as saved (no rotation, ~72% of the land used)
 *   rotate  the sample with rotation allowed
 *   tight   the sample with expansions locked again until ~95% of the land is used
 *
 * Usage: bun scripts/bench.ts [--cases loose,tight] [--seconds 5,20] [--seeds 6]
 *                             [--jobs 6] [--ops] [--engine path/to/engine.ts]
 */
import path from "node:path";
import { parseArgs } from "node:util";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import type { OperatorStats, createEngine } from "../src/engine.ts";
import { buildInput, spaceSummary } from "../src/input.ts";
import type { EngineInput } from "../src/input.ts";
import { reportLayout } from "../src/scoring.ts";
import { parseState } from "../src/setup.ts";
import type { CitySetup, Options } from "../src/setup.ts";
import { isValidLayout } from "../src/validate.ts";

const CITY = "Capital";
const SEED_BASE = 1000;
const SEED_STRIDE = 7919;
const TIGHT_SHARE = 0.95;
const MS_PER_SECOND = 1000;
const DIGITS = 4;
const PERCENT = 100;

const CASES = ["loose", "rotate", "tight"] as const;
type CaseName = (typeof CASES)[number];

interface Job {
  caseName: CaseName;
  /** Engine module to load instead of `src/engine.ts` (A/B tests of variants). */
  engine?: string;
  seconds: number;
  seed: number;
}

interface JobResult extends Job {
  iterations: number;
  operators: Record<string, OperatorStats>;
  score: number;
  unplaced: number;
  valid: boolean;
}

const loadSample = (): { options: Options; setup: CitySetup } => {
  const parsed = parseState(sampleSetup);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  const setup = parsed.state.cities[CITY];
  if (setup === undefined) {
    throw new Error(`The sample setup has no ${CITY}`);
  }
  return { options: parsed.state.opts, setup };
};

const landShare = (input: EngineInput): number => {
  const { land, needLand } = spaceSummary(input);
  return needLand / Math.max(1, land);
};

/** Locks the last-unlocked expansions again while the land stays above TIGHT_SHARE use. */
const tighten = (
  setup: CitySetup,
  options: Options,
  seed: number
): CitySetup => {
  let current = setup;
  for (let drop = 1; drop < setup.unlocked.length; drop += 1) {
    const next = { ...setup, unlocked: setup.unlocked.slice(0, -drop) };
    const share = landShare(buildInput(CITY, next, options, seed));
    if (share > 1) {
      break;
    }
    current = next;
    if (share >= TIGHT_SHARE) {
      break;
    }
  }
  return current;
};

const caseInput = (job: Job): EngineInput => {
  const { options, setup } = loadSample();
  const timed = { ...options, seconds: job.seconds };
  switch (job.caseName) {
    case "rotate": {
      return buildInput(CITY, setup, { ...timed, rotate: 1 }, job.seed);
    }
    case "tight": {
      return buildInput(CITY, tighten(setup, timed, job.seed), timed, job.seed);
    }
    default: {
      return buildInput(CITY, setup, timed, job.seed);
    }
  }
};

const runJob = async (job: Job): Promise<JobResult> => {
  const input = caseInput(job);
  const module = (await import(
    job.engine ? path.resolve(job.engine) : "../src/engine.ts"
  )) as { createEngine: typeof createEngine };
  const operators: Record<string, OperatorStats> = {};
  let iterations = 0;
  const layout = module.createEngine(input, { stats: operators }).run({
    onProgress: (progress) => {
      ({ iterations } = progress);
    },
  });
  const report = reportLayout(input, layout);
  return {
    ...job,
    iterations,
    operators,
    score: report.score,
    unplaced: report.unplaced.length,
    valid: isValidLayout(input, layout),
  };
};

const runInChild = async (job: Job): Promise<JobResult> => {
  const child = Bun.spawn(
    [
      "bun",
      path.join(import.meta.dirname, "bench.ts"),
      "--job",
      JSON.stringify(job),
    ],
    { stderr: "inherit", stdout: "pipe" }
  );
  const text = await new Response(child.stdout).text();
  await child.exited;
  return JSON.parse(text) as JobResult;
};

const runAll = async (
  jobs: Job[],
  concurrency: number
): Promise<JobResult[]> => {
  const results: JobResult[] = [];
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < jobs.length) {
      const job = jobs[next];
      next += 1;
      // oxlint-disable-next-line no-await-in-loop -- each lane runs its jobs one by one
      results.push(await runInChild(job));
    }
  };
  await Promise.all(Array.from({ length: concurrency }, lane));
  return results;
};

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

const summarise = (results: JobResult[], showOperators: boolean): void => {
  const groups = Map.groupBy(
    results,
    (result) => `${result.caseName} ${result.seconds}s`
  );
  for (const [label, group] of groups) {
    const scores = group.map((result) => result.score);
    const rate = mean(
      group.map((result) => result.iterations / result.seconds)
    );
    const invalid = group.filter((result) => !result.valid).length;
    console.log(
      `${label.padEnd(12)} mean=${mean(scores).toFixed(DIGITS)} min=${Math.min(...scores).toFixed(DIGITS)} max=${Math.max(...scores).toFixed(DIGITS)} it/s=${Math.round(rate)} unplaced=${mean(group.map((result) => result.unplaced)).toFixed(1)}${invalid ? ` INVALID=${invalid}` : ""}`
    );
    if (!showOperators) {
      continue;
    }
    const totals: Record<string, OperatorStats> = {};
    for (const result of group) {
      for (const [name, stats] of Object.entries(result.operators)) {
        const total = totals[name] ?? {
          accepted: 0,
          calls: 0,
          improved: 0,
          ms: 0,
          valid: 0,
          work: 0,
        };
        total.accepted += stats.accepted;
        total.calls += stats.calls;
        total.improved += stats.improved;
        total.ms += stats.ms;
        total.valid += stats.valid;
        total.work += stats.work;
        totals[name] = total;
      }
    }
    const allWork = Object.values(totals).reduce(
      (sum, stats) => sum + stats.work,
      0
    );
    const allMs = Object.values(totals).reduce(
      (sum, stats) => sum + stats.ms,
      0
    );
    for (const [name, stats] of Object.entries(totals)) {
      const share = (part: number, whole: number): string =>
        `${((PERCENT * part) / Math.max(1, whole)).toFixed(1)}%`;
      console.log(
        `  ${name.padEnd(10)} calls=${share(stats.calls, mean(group.map((result) => result.iterations)) * group.length)} valid=${share(stats.valid, stats.calls)} accepted=${share(stats.accepted, stats.calls)} improved=${share(stats.improved, stats.calls)} work=${share(stats.work, allWork)} time=${share(stats.ms, allMs)} us/call=${((MS_PER_SECOND * stats.ms) / Math.max(1, stats.calls)).toFixed(2)} work/call=${(stats.work / Math.max(1, stats.calls)).toFixed(1)}`
      );
    }
  }
};

const main = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      cases: { default: "loose,rotate,tight", type: "string" },
      engine: { type: "string" },
      jobs: { default: "6", type: "string" },
      job: { type: "string" },
      ops: { default: false, type: "boolean" },
      seconds: { default: "5", type: "string" },
      seeds: { default: "6", type: "string" },
    },
  });
  if (values.job) {
    process.stdout.write(
      JSON.stringify(await runJob(JSON.parse(values.job) as Job))
    );
    return;
  }
  const cases = values.cases
    .split(",")
    .filter((name): name is CaseName => CASES.includes(name as CaseName));
  const budgets = values.seconds.split(",").map(Number);
  const seeds = Number(values.seeds);
  const jobs: Job[] = [];
  for (const caseName of cases) {
    for (const seconds of budgets) {
      for (let index = 0; index < seeds; index += 1) {
        jobs.push({
          caseName,
          engine: values.engine,
          seconds,
          seed: SEED_BASE + index * SEED_STRIDE,
        });
      }
    }
  }
  const started = Date.now();
  const results = await runAll(jobs, Number(values.jobs));
  results.sort((left, right) => left.seed - right.seed);
  summarise(results, values.ops);
  console.log(
    `(${jobs.length} runs in ${((Date.now() - started) / MS_PER_SECOND).toFixed(0)} s)`
  );
};

await main();
