/** What the Treasure Hunt planner's pickers list, and how it is searched. */
import type { HuntTier } from "@hoh-tools/battles/data";
import { heroName } from "@hoh-tools/equipment/data";

import type { HuntBattle } from "./hunt-model.ts";
import { matchesSearch } from "./team-model.ts";

/** The start option that follows the game. */
export const FOLLOW = "follow";

export type StartOption = HuntBattle | typeof FOLLOW;

export interface StartGroup {
  items: StartOption[];
  /** Heading; empty for the option that follows the game. */
  value: string;
}

export interface TierSummary {
  battles: number;
  /** Negotiations: they heal, and don't count for Exhaustion. */
  shrines: number;
  stages: number;
}

const DECIMALS = 1;

export const battleName = (battle: HuntBattle): string =>
  `Stage ${battle.stage + 1} · ${battle.encounter}`;

const stageName = (battle: HuntBattle): string => `Stage ${battle.stage + 1}`;

export const summarizeTier = (tier: HuntTier): TierSummary => {
  const encounters = tier.stages.flat();
  const shrines = encounters.filter(({ battle }) => battle === null).length;
  return {
    battles: encounters.length - shrines,
    shrines,
    stages: tier.stages.length,
  };
};

/** "1.3× average": enemy levels and heroes next to the tier's average battle. */
export const demandText = (demand: number): string =>
  `${demand.toFixed(DECIMALS)}× average`;

const battleSearchText = (battle: HuntBattle): string =>
  [
    "Stage",
    `${battle.stage + 1}-${battle.encounter}`,
    ...battle.enemyHeroes.map(heroName),
  ].join(" ");

/** The options a search leaves: following the game first, then the battles by stage. */
export const groupStarts = (
  battles: readonly HuntBattle[],
  followLabel: string,
  query: string
): StartGroup[] => {
  const groups: StartGroup[] = matchesSearch(followLabel, query)
    ? [{ items: [FOLLOW], value: "" }]
    : [];
  for (const battle of battles) {
    if (
      matchesSearch(`${battleSearchText(battle)} ${battleName(battle)}`, query)
    ) {
      const value = stageName(battle);
      const last = groups.at(-1);
      if (last?.value === value) {
        last.items.push(battle);
      } else {
        groups.push({ items: [battle], value });
      }
    }
  }
  return groups;
};
