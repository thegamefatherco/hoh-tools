import { NO_PLAN_OVERRIDES } from "@hoh-tools/equipment/relevance";
import type { PlanOverrides } from "@hoh-tools/equipment/relevance";

import { parsePlanOverrides } from "./hero-plans.ts";
import { useServerState } from "./use-server-state.ts";
import type { ServerStore } from "./use-server-state.ts";

const STORE: ServerStore<PlanOverrides> = {
  empty: NO_PLAN_OVERRIDES,
  parse: parsePlanOverrides,
  prefix: "hoh-tools.hero-plans.",
};

/** The player's own plans for their heroes on a server. */
export const useHeroPlans = (
  server: string | null
): [PlanOverrides, (update: (plans: PlanOverrides) => PlanOverrides) => void] =>
  useServerState(STORE, server);
