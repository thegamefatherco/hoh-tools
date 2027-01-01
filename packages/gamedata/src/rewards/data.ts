/** Names of rewards and portals, extracted by scripts/extract/rewards.ts. */
import rewardsJson from "./data.json" with { type: "json" };
import type { RewardData } from "./types.ts";

export type * from "./types.ts";

// Via `unknown`: the JSON's pairs are typed as arrays, not tuples.
export const REWARD_DATA = rewardsJson as unknown as RewardData;
