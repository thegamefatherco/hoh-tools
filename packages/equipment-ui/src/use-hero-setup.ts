import { EMPTY_HERO_SETUP, parseHeroSetup } from "./hero-optimizer-model.ts";
import type { HeroSetup } from "./hero-optimizer-model.ts";
import { useServerState } from "./use-server-state.ts";
import type { ServerStore } from "./use-server-state.ts";

const STORE: ServerStore<HeroSetup> = {
  empty: EMPTY_HERO_SETUP,
  parse: parseHeroSetup,
  prefix: "hoh-tools.hero-setup.",
};

/** What heroes are optimized for on their page, the same for every hero of a server. */
export const useHeroSetup = (
  server: string | null
): [HeroSetup, (update: (setup: HeroSetup) => HeroSetup) => void] =>
  useServerState(STORE, server);
