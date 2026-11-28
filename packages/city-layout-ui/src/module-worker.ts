import type { OptimizerWorker } from "./optimizer-client";

/**
 * Starts an optimizer search as a module worker that Vite bundles next to the page. Suits a
 * normal web page; extension pages load their worker from a file inside the extension.
 */
export const createModuleWorker = (): OptimizerWorker =>
  new Worker(new URL("optimizer.worker.ts", import.meta.url), {
    type: "module",
  });
