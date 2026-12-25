import { CityLayoutOptimizer } from "@hoh-tools/city-layout-ui/city-layout-optimizer";
import type { OptimizerWorker } from "@hoh-tools/city-layout-ui/optimizer-client";

import { useGameCities } from "@/hooks/use-game-cities";

/** Loads a search worker from the extension's own files; see entrypoints/city-layout-worker.ts. */
const createWorker = (): OptimizerWorker =>
  new Worker(browser.runtime.getURL("/city-layout-worker.js"));

export const CityLayoutTool = () => {
  const gameCities = useGameCities();
  return (
    <CityLayoutOptimizer createWorker={createWorker} gameCities={gameCities} />
  );
};
