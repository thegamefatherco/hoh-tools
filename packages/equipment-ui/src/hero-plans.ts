/** The player's plans for heroes: whether items are kept for them. */
import { heroById, heroName } from "@hoh-tools/equipment/data";
import { NO_PLAN_OVERRIDES } from "@hoh-tools/equipment/relevance";
import type {
  HeroPlan,
  PlanOverride,
  PlanOverrides,
} from "@hoh-tools/equipment/relevance";

import { isRecord } from "./stat-priorities.ts";

export const PLAN_LABELS: Readonly<Record<HeroPlan, string>> = {
  inUse: "In use",
  later: "Later",
  unlikely: "Unlikely",
};

/** "auto" leaves the plan to the hero's gear and tier. */
export type PlanChoice = PlanOverride | "auto";

export const planChoice = (
  overrides: PlanOverrides,
  heroId: string
): PlanChoice => overrides[heroId] ?? "auto";

export const setPlanChoice = (
  overrides: PlanOverrides,
  heroId: string,
  choice: PlanChoice
): PlanOverrides => {
  const others = Object.fromEntries(
    Object.entries(overrides).filter(([id]) => id !== heroId)
  );
  return choice === "auto" ? others : { ...others, [heroId]: choice };
};

const isOverride = (value: unknown): value is PlanOverride =>
  value === "later" || value === "unlikely";

/** Saved overrides, without unknown heroes and plans. */
export const parsePlanOverrides = (value: unknown): PlanOverrides => {
  if (!isRecord(value)) {
    return NO_PLAN_OVERRIDES;
  }
  const overrides: Record<string, PlanOverride> = {};
  for (const [heroId, plan] of Object.entries(value)) {
    if (heroById(heroId) !== undefined && isOverride(plan)) {
      overrides[heroId] = plan;
    }
  }
  return overrides;
};

/** "Later · Jane Austen", or just the name of a hero in use. */
export const plannedHeroName = (
  heroId: string,
  plan: HeroPlan | null
): string =>
  plan === "later"
    ? `${PLAN_LABELS.later} · ${heroName(heroId)}`
    : heroName(heroId);
