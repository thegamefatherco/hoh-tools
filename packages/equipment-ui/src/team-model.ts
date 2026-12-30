/** The team optimizer's state: hero placement, per-encounter tuning and the team plan. */
import { laneOfSlot, stageBattle, stageById } from "@hoh-tools/battles/data";
import type {
  Battle,
  Difficulty,
  HeroSlot,
  Stage,
} from "@hoh-tools/battles/data";
import {
  FACTOR_IDS,
  colorMatchup,
  encounterProfile,
  tuneWeights,
} from "@hoh-tools/battles/tuning";
import type {
  EncounterProfile,
  Factor,
  FactorId,
} from "@hoh-tools/battles/tuning";
import { heroById, heroName, heroWeights } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { allocateTeam } from "@hoh-tools/equipment/team";
import type { TeamMember, TeamPlan } from "@hoh-tools/equipment/team";

import {
  NO_STAT_LEVELS,
  applyStatLevels,
  isRecord,
  parseStatPriorities,
} from "./stat-priorities.ts";
import type { StatLevels, StatPriorities } from "./stat-priorities.ts";

export const PRIORITIES: readonly { id: number; label: string }[] = [
  { id: 0.5, label: "Low" },
  { id: 1, label: "Normal" },
  { id: 2, label: "High" },
];

const PRIORITY_VALUES = new Set(PRIORITIES.map((priority) => priority.id));
export const DEFAULT_PRIORITY = 1;

export interface SlotPick {
  heroId: string;
  priority: number;
}

/** A battle, and how gear is tuned for it. */
export interface BattleChoice {
  difficulty: Difficulty;
  /** Tuning factors switched off. */
  disabled: FactorId[];
  stageId: string | null;
}

export const NO_BATTLE: BattleChoice = {
  difficulty: "Normal",
  disabled: [],
  stageId: null,
};

export interface TeamSetup extends BattleChoice {
  allowTaking: boolean;
  /** The team finder asks for a Defender and a Healer or Supporter. */
  balanced: boolean;
  /** The team finder keeps the heroes already placed and only fills the other slots. */
  keepPlaced: boolean;
  mode: StatMode;
  /** Heroes by slot id (as a string: JSON keys). */
  slots: Record<string, SlotPick>;
  /** The player's stat levels by hero, kept whatever the battle or slot. */
  statPriorities: StatPriorities;
}

export const EMPTY_SETUP: TeamSetup = {
  ...NO_BATTLE,
  allowTaking: true,
  balanced: true,
  keepPlaced: false,
  mode: "current",
  slots: {},
  statPriorities: {},
};

const parseSlots = (value: unknown): Record<string, SlotPick> => {
  if (!isRecord(value)) {
    return {};
  }
  const slots: Record<string, SlotPick> = {};
  for (const [slot, pick] of Object.entries(value)) {
    if (isRecord(pick) && typeof pick.heroId === "string") {
      slots[slot] = {
        heroId: pick.heroId,
        priority:
          typeof pick.priority === "number" &&
          PRIORITY_VALUES.has(pick.priority)
            ? pick.priority
            : DEFAULT_PRIORITY,
      };
    }
  }
  return slots;
};

export const parseFlag = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

/** A saved battle choice, without the stages and factors that are unknown. */
export const parseBattleChoice = (
  value: Readonly<Record<string, unknown>>
): BattleChoice => {
  const factorIds: readonly string[] = FACTOR_IDS;
  return {
    difficulty: value.difficulty === "Hard" ? "Hard" : "Normal",
    disabled: Array.isArray(value.disabled)
      ? (value.disabled.filter(
          (id) => typeof id === "string" && factorIds.includes(id)
        ) as FactorId[])
      : [],
    stageId:
      typeof value.stageId === "string" &&
      stageById(value.stageId) !== undefined
        ? value.stageId
        : null,
  };
};

/** A saved setup, with anything unknown or malformed replaced by the defaults. */
export const parseSetup = (value: unknown): TeamSetup => {
  if (!isRecord(value)) {
    return EMPTY_SETUP;
  }
  return {
    ...parseBattleChoice(value),
    allowTaking: parseFlag(value.allowTaking, EMPTY_SETUP.allowTaking),
    balanced: parseFlag(value.balanced, EMPTY_SETUP.balanced),
    keepPlaced: parseFlag(value.keepPlaced, EMPTY_SETUP.keepPlaced),
    mode: value.mode === "potential" ? "potential" : "current",
    slots: parseSlots(value.slots),
    statPriorities: parseStatPriorities(value.statPriorities),
  };
};

/** The setup with a hero placed in a slot, or the slot emptied. */
export const setSlot = (
  setup: TeamSetup,
  slotId: number,
  pick: SlotPick | null
): TeamSetup => {
  const key = String(slotId);
  const slots = Object.fromEntries(
    Object.entries(setup.slots).filter(([slot]) => slot !== key)
  );
  if (pick !== null) {
    slots[key] = pick;
  }
  return { ...setup, slots };
};

/** The battle the setup points at, at its difficulty. */
export const setupBattle = ({
  difficulty,
  stageId,
}: Pick<BattleChoice, "difficulty" | "stageId">): Battle | undefined => {
  const stage: Stage | undefined =
    stageId === null ? undefined : stageById(stageId);
  return stage === undefined ? undefined : stageBattle(stage, difficulty);
};

/** Whether a rule allows a value: an empty rule allows any. */
const allows = (rule: readonly string[], value: string): boolean =>
  rule.length === 0 || rule.includes(value);

/** Whether the battle lets a hero in at all: many only take some classes, colours or types. */
export const allowedInBattle = (heroId: string, battle: Battle): boolean => {
  const def = heroById(heroId);
  return (
    allows(battle.requiredClasses, def?.class ?? "") &&
    allows(battle.requiredColors, def?.color ?? "") &&
    allows(battle.requiredTypes, def?.unitType ?? "")
  );
};

/** Whether a hero may sit in a slot of the battle: the battle's rules and the slot's classes. */
export const allowedIn = (
  heroId: string,
  battle: Battle,
  slot: HeroSlot
): boolean =>
  allowedInBattle(heroId, battle) &&
  allows(slot.classes, heroById(heroId)?.class ?? "");

/**
 * The slot picks that still hold in this battle: the slot exists, the hero is owned, fits the
 * battle's and the slot's rules and is not already placed in an earlier slot.
 */
export const validPicks = (
  battle: Battle,
  setup: TeamSetup,
  owned: ReadonlySet<string>
): Map<number, SlotPick> => {
  const picks = new Map<number, SlotPick>();
  const placed = new Set<string>();
  for (const lane of battle.lanes) {
    for (const slot of lane.slots) {
      const pick = setup.slots[String(slot.id)];
      if (
        pick !== undefined &&
        owned.has(pick.heroId) &&
        !placed.has(pick.heroId) &&
        allowedIn(pick.heroId, battle, slot)
      ) {
        picks.set(slot.id, pick);
        placed.add(pick.heroId);
      }
    }
  }
  return picks;
};

/**
 * Fills the empty slots with the game's suggested heroes the player owns, each in the first
 * free slot that takes them. Slots already filled stay as they are.
 */
export const withSuggested = (
  battle: Battle,
  setup: TeamSetup,
  owned: ReadonlySet<string>
): Record<string, SlotPick> => {
  const picks = validPicks(battle, setup, owned);
  const slots: Record<string, SlotPick> = Object.fromEntries(
    [...picks].map(([slot, pick]) => [String(slot), pick])
  );
  const placed = new Set([...picks.values()].map((pick) => pick.heroId));
  for (const heroId of battle.suggested) {
    if (owned.has(heroId) && !placed.has(heroId)) {
      const slot = battle.lanes
        .flatMap((lane) => lane.slots)
        .find(
          (candidate) =>
            slots[String(candidate.id)] === undefined &&
            allowedIn(heroId, battle, candidate)
        );
      if (slot !== undefined) {
        slots[String(slot.id)] = { heroId, priority: DEFAULT_PRIORITY };
        placed.add(heroId);
      }
    }
  }
  return slots;
};

export interface TunedMember {
  factors: Factor[];
  hero: OwnedHero;
  lane: number;
  matchup: { dealt: number; taken: number } | null;
  member: TeamMember;
  profile: EncounterProfile;
  slotId: number;
}

/** A hero with weights tuned for a lane of the battle, not yet in a slot. */
export type TunedHero = Omit<TunedMember, "member" | "slotId"> & {
  weights: TeamMember["weights"];
};

/** The game's weights for a hero, with the player's stat levels, tuned for the encounter. */
export const tuneHero = (
  hero: OwnedHero,
  profile: EncounterProfile,
  disabled: ReadonlySet<FactorId>,
  levels: StatLevels = NO_STAT_LEVELS
): TunedHero => {
  const color = heroById(hero.id)?.color ?? "";
  const tuned = tuneWeights(
    applyStatLevels(heroWeights(hero), levels),
    color,
    profile,
    disabled
  );
  return {
    factors: tuned.factors,
    hero,
    lane: profile.lane,
    matchup: colorMatchup(profile, color),
    profile,
    weights: tuned.weights,
  };
};

export const placeHero = (
  { weights, ...tuned }: TunedHero,
  slotId: number,
  priority: number
): TunedMember => ({
  ...tuned,
  member: { hero: tuned.hero, priority, weights },
  slotId,
});

/** The placed heroes, each with weights tuned for their lane of the battle. */
export const tunedMembers = (
  battle: Battle,
  setup: TeamSetup,
  heroes: readonly OwnedHero[]
): TunedMember[] => {
  const byId = new Map(heroes.map((hero) => [hero.id, hero]));
  const disabled = new Set(setup.disabled);
  const picks = validPicks(battle, setup, new Set(byId.keys()));
  const members: TunedMember[] = [];
  for (const [slotId, pick] of picks) {
    const hero = byId.get(pick.heroId);
    if (hero !== undefined) {
      const lane = laneOfSlot(battle, slotId)?.index ?? 0;
      const tuned = tuneHero(
        hero,
        encounterProfile(battle, lane),
        disabled,
        setup.statPriorities[hero.id]
      );
      members.push(placeHero(tuned, slotId, pick.priority));
    }
  }
  return members;
};

export const planTeam = (
  members: readonly TunedMember[],
  items: readonly OwnedItem[],
  setup: TeamSetup,
  nodeBudget?: number
): TeamPlan =>
  allocateTeam(
    members.map((entry) => entry.member),
    items,
    { allowTaking: setup.allowTaking, mode: setup.mode, nodeBudget }
  );

/** Owned heroes the game has weights for, by display name. */
export const pickableHeroes = (heroes: readonly OwnedHero[]): OwnedHero[] =>
  heroes
    .filter((hero) => Object.keys(heroWeights(hero)).length > 0)
    .toSorted((left, right) =>
      heroName(left.id).localeCompare(heroName(right.id))
    );

const SEARCH_TOKEN = /\s+/u;

/** True when every word of the query appears in the text (case-insensitive). */
export const matchesSearch = (text: string, query: string): boolean => {
  const haystack = text.toLowerCase();
  return query
    .toLowerCase()
    .split(SEARCH_TOKEN)
    .filter((token) => token !== "")
    .every((token) => haystack.includes(token));
};
