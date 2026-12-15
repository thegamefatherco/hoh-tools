import { serveSolverRequests } from "@hoh-tools/negotiation-ui/solver-host";

/** Bundled even in dev: Chrome kills the renderer on a cross-origin (dev server) worker. */
export default defineUnlistedScript(() => {
  serveSolverRequests();
});
