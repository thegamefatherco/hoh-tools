import { serveOptimizerRequests } from "@hoh-tools/city-layout-ui/optimizer-host";

/** Bundled even in dev: Chrome kills the renderer on a cross-origin (dev server) worker. */
export default defineUnlistedScript(() => {
  serveOptimizerRequests();
});
