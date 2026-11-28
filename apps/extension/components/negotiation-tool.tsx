import { NegotiationSolver } from "@hoh-tools/negotiation-ui/negotiation-solver";
import type { SolverWorker } from "@hoh-tools/negotiation-ui/solver-client";

/** Loads the worker from the extension's own files; see entrypoints/solver-worker.ts. */
const createWorker = (): SolverWorker =>
  new Worker(browser.runtime.getURL("/solver-worker.js"));

export const NegotiationTool = () => (
  <NegotiationSolver createWorker={createWorker} />
);
