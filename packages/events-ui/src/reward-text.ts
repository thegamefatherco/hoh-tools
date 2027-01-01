import { EVENT_DATA } from "@hoh-tools/gamedata/events";
import type { RewardProfile } from "@hoh-tools/gamedata/proto/event-details";
import { REWARD_DATA } from "@hoh-tools/gamedata/rewards";
import type { DynamicCase, Reward } from "@hoh-tools/gamedata/rewards";

/** Puts rewards into words: "600 Diogenes Chits, Small Home". */

export interface RewardContext extends RewardProfile {
  /** Ids of the events that run, such as "Event_VictorianSherlock_1". */
  running: readonly string[];
}

const WORD_BREAK = /_+|(?<=[a-z\d])(?=[A-Z])/gu;
const AGE = "age.";
const EVENT = "event.";
const TIER = "tier.";
const MAX_OPTIONS = 3;

const amounts = new Intl.NumberFormat("en");

/** "Event_Armament" → "Event Armament", for what the game data has no name for. */
const readable = (id: string): string => {
  const words = id.replaceAll(WORD_BREAK, " ").trim();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};

export const resourceName = (id: string, amount = 1): string => {
  const names = REWARD_DATA.resources[id.replaceAll("|", "_")];
  return (
    (amount === 1 ? names?.[0] : (names?.[1] ?? names?.[0])) ?? readable(id)
  );
};

const counted = (amount: number, name: string): string =>
  amount === 0 ? name : `${amounts.format(amount)} ${name}`;
const times = (amount: number, name: string): string =>
  amount <= 1 ? name : `${amounts.format(amount)}× ${name}`;

const withAmounts = (
  rewards: readonly Reward[],
  change: (amount: number) => number
): Reward[] =>
  rewards.map((reward) =>
    "amount" in reward ? { ...reward, amount: change(reward.amount) } : reward
  );

/** What a dynamic reward is for this player. Without amounts while what decides them is unknown. */
const caseFor = (
  cases: readonly DynamicCase[],
  { age, running, tier }: RewardContext
): Reward[] => {
  const byEvent = cases.find(
    ([when]) =>
      when.startsWith(EVENT) && running.includes(when.slice(EVENT.length))
  );
  const byTier = cases.find(([when]) => when === `${TIER}${tier}`);
  const ageIndex = REWARD_DATA.ages.indexOf(age ?? "");
  const byAge = cases.findLast(
    ([when]) =>
      when.startsWith(AGE) && REWARD_DATA.ages.indexOf(when) <= ageIndex
  );
  const byDefault = cases.find(([when]) => when === "default");
  const match = byEvent ?? byTier ?? byAge ?? byDefault;
  return match === undefined
    ? withAmounts(
        cases.find(([, rewards]) => rewards.length > 0)?.[1] ?? [],
        () => 0
      )
    : match[1];
};

/** Expansions on land and on water come as two rewards; the player gets one number. */
const withOneExpansions = (rewards: readonly Reward[]): Reward[] => {
  let amount = 0;
  const others: Reward[] = [];
  for (const reward of rewards) {
    if (reward.kind === "expansions") {
      amount += reward.amount;
    } else {
      others.push(reward);
    }
  }
  return amount === 0 ? others : [...others, { amount, kind: "expansions" }];
};

/** One text per reward; the same reward twice is told once. */
const textsOf = (
  rewards: readonly Reward[],
  context: RewardContext
): string[] => [
  ...new Set(
    withOneExpansions(rewards).flatMap((reward): string[] => {
      switch (reward.kind) {
        case "resource": {
          const { amount, id } = reward;
          return [counted(amount, resourceName(id, amount))];
        }
        case "dynamic": {
          const cases = REWARD_DATA.dynamic[reward.id];
          return cases === undefined
            ? [times(reward.amount, readable(reward.id))]
            : textsOf(
                withAmounts(
                  caseFor(cases, context),
                  (amount) => amount * reward.amount
                ),
                context
              );
        }
        case "chest": {
          const options = [
            ...new Set(
              reward.options.map((option) =>
                textsOf(option, context).join(" + ")
              )
            ),
          ].filter((option) => option !== "");
          const more = options.length - MAX_OPTIONS;
          const shown = options.slice(0, MAX_OPTIONS).join(" / ");
          return more > 0
            ? [`one of ${shown} / ${more} ${more === 1 ? "other" : "others"}`]
            : [options.length > 1 ? `one of ${shown}` : shown];
        }
        case "kit": {
          const name = REWARD_DATA.kits[reward.id] ?? "Selection Kit";
          return [times(reward.amount, name)];
        }
        case "equipment": {
          return [times(reward.amount, readable(reward.id))];
        }
        case "expansions": {
          const { amount } = reward;
          return [`${amount} ${amount === 1 ? "expansion" : "expansions"}`];
        }
        case "goods": {
          return ["Goods"];
        }
        case "hero": {
          return [EVENT_DATA.heroes[reward.id] ?? readable(reward.id)];
        }
        case "relic": {
          return [REWARD_DATA.relics[reward.id] ?? readable(reward.id)];
        }
        default: {
          return [readable(reward.id)];
        }
      }
    })
  ),
];

/** Empty when the player gets nothing there, such as before some age. */
export const rewardsText = (
  rewards: readonly Reward[],
  context: RewardContext
): string => textsOf(rewards, context).join(", ");
