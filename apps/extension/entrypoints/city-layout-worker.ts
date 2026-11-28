import { serveOptimizerRequests } from "@hoh-tools/city-layout-ui/optimizer-host";

/**
 * A city layout search worker, built into the extension as `/city-layout-worker.js`.
 * Like the solver worker, it must be a file of the extension: Chrome kills the renderer
 * when an extension page starts a worker from another origin (the dev server's).
 */
export default defineUnlistedScript(() => {
  serveOptimizerRequests();
});
