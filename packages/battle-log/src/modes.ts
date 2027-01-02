import { BATTLES, huntTier, STAGES, stageLabel } from "@hoh-tools/battles/data";
import type { BattleKind, Stage } from "@hoh-tools/battles/data";
import type { BattleLocation } from "@hoh-tools/gamedata/proto/battle-types";

/**
 * The kinds of battles in the log, in the order of its filter. To tell a new one apart, add it
 * here and to `modeOf`.
 */
export const BATTLE_MODES = [
  { id: "arena", label: "Arena" },
  { id: "elite-arena", label: "Elite Arena" },
  { id: "atlantis", label: "Atlantis" },
  { id: "historic", label: "Historic battles" },
  { id: "treasure-hunt", label: "Treasure Hunt" },
  { id: "campaign", label: "Campaign" },
  { id: "tesla-storm", label: "Tesla Storm" },
  { id: "dungeon", label: "Dungeons" },
  { id: "other", label: "Other battles" },
] as const;

export type BattleModeId = (typeof BATTLE_MODES)[number]["id"];

const MODE_LABELS = new Map<BattleModeId, string>(
  BATTLE_MODES.map(({ id, label }) => [id, label])
);

export const modeLabel = (mode: BattleModeId): string =>
  MODE_LABELS.get(mode) ?? mode;

const MODE_OF_KIND: Readonly<Record<BattleKind, BattleModeId>> = {
  campaign: "campaign",
  dungeon: "dungeon",
  historic: "historic",
  teslaStorm: "tesla-storm",
  treasureHunt: "treasure-hunt",
};
const MODE_OF_TYPE: Readonly<Record<string, BattleModeId>> = {
  CampaignMapBattleLocationDTO: "campaign",
  HeroTreasureHuntEncounterLocationDTO: "treasure-hunt",
  HistoricBattleLocationDTO: "historic",
  WoABattleLocationDTO: "atlantis",
};
const ELITE = /^Elite/u;

/** Stages by the battles they are, and by their own id. */
const STAGE_INDEX = new Map<string, Stage>([
  ...STAGES.flatMap((stage) =>
    Object.values(stage.battles).map((battle) => [battle, stage] as const)
  ),
  ...STAGES.map((stage) => [stage.id, stage] as const),
]);

const stageOf = ({
  battlefield,
  encounter,
  hunt,
}: BattleLocation): Stage | undefined => {
  const huntBattle =
    hunt === undefined
      ? undefined
      : huntTier(hunt.tier)?.stages[hunt.stage]?.find(
          ({ id }) => id === hunt.encounter
        )?.battle;
  return STAGE_INDEX.get(encounter ?? huntBattle ?? battlefield ?? "");
};

export const modeOf = (location: BattleLocation): BattleModeId => {
  if (location.pvp !== undefined) {
    return ELITE.test(location.pvp) ? "elite-arena" : "arena";
  }
  const stage = stageOf(location);
  return stage === undefined
    ? (MODE_OF_TYPE[location.type] ?? "other")
    : MODE_OF_KIND[stage.kind];
};

/** What the title needs of the mode's own name: "Treasure Hunt · " repeats it. */
const withoutMode = (label: string): string =>
  label.replace(/^Treasure Hunt · /u, "");

/** Where it was: "Emerald Highlands 1-2", "Stage 2", "Grandmaster I · Stage 1 · 19"; null for none. */
export const placeLabel = (location: BattleLocation): string | null => {
  const stage = stageOf(location);
  if (stage !== undefined) {
    const label = withoutMode(stageLabel(stage));
    return location.difficulty === "Hard" ? `${label} (Hard)` : label;
  }
  if (location.pvp !== undefined && ELITE.test(location.pvp)) {
    return `Stage ${(location.stage ?? 0) + 1}`;
  }
  return null;
};

const BATTLE_INDEX = new Map(BATTLES.map((battle) => [battle.id, battle]));

/** Seconds the battle may last, when the game data says so. */
export const timeLimitOf = ({ battlefield }: BattleLocation): number | null =>
  BATTLE_INDEX.get(battlefield ?? "")?.maxDuration ?? null;
