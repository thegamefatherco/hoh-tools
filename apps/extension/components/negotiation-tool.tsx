import { NegotiationSolver } from "@hoh-tools/negotiation-ui/negotiation-solver";
import type { SolverWorker } from "@hoh-tools/negotiation-ui/solver-client";

import { useGameNegotiation } from "@/hooks/use-game-negotiation";

/** Loads the worker from the extension's own files; see entrypoints/solver-worker.ts. */
const createWorker = (): SolverWorker =>
  new Worker(browser.runtime.getURL("/solver-worker.js"));

export const NegotiationTool = () => {
  const liveGame = useGameNegotiation();
  return <NegotiationSolver createWorker={createWorker} liveGame={liveGame} />;
};
