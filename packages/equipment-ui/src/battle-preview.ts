/**
 * Plain summaries of a battle's enemies: per wave for the encounter panel, and one line per stage
 * for the battle picker. No React here, so it can be tested.
 */
import { stageBattle, unitByRef } from "@hoh-tools/battles/data";
import type { Battle, Objective, Stage } from "@hoh-tools/battles/data";
import { heroById, heroName } from "@hoh-tools/equipment/data";

const UNIT_PREFIX = "Unit_";
const NON_FIGHTERS = new Set(["Spawner"]);
/** Enemy colours a picker line has room for. */
const PREVIEW_COLORS = 3;

export const OBJECTIVES: Readonly<Record<Objective, string>> = {
  protect: "Protect the gate or allies",
  survive: "Keep your heroes alive",
  time: "Win fast: stars for time left",
};

export const OBJECTIVE_SHORT: Readonly<Record<Objective, string>> = {
  protect: "Protect",
  survive: "Survive",
  time: "Timed",
};

export interface WaveSummary {
  /** Squads per colour, most first. */
  colors: [string, number][];
  /** Enemy heroes by display name. */
  heroes: string[];
  levels: [number, number];
  squads: number;
}

const enemyName = (unitId: string): string => {
  const id = unitId.startsWith(UNIT_PREFIX)
    ? unitId.slice(UNIT_PREFIX.length)
    : unitId;
  return heroById(id) === undefined ? id : heroName(id);
};

/** Each wave's fighting squads in one lane (spawners left out). */
export const summarizeWaves = (battle: Battle, lane: number): WaveSummary[] =>
  battle.waves.map((wave) => {
    const colors = new Map<string, number>();
    const heroes = new Set<string>();
    let low = Number.POSITIVE_INFINITY;
    let high = 0;
    let squads = 0;
    for (const [ref, level, enemyLane] of wave) {
      const unit = unitByRef(ref);
      if (
        enemyLane === lane &&
        unit !== undefined &&
        !NON_FIGHTERS.has(unit.type)
      ) {
        squads += 1;
        colors.set(unit.color, (colors.get(unit.color) ?? 0) + 1);
        low = Math.min(low, level);
        high = Math.max(high, level);
        if (unit.hero) {
          heroes.add(enemyName(unit.id));
        }
      }
    }
    return {
      colors: [...colors].toSorted((left, right) => right[1] - left[1]),
      heroes: [...heroes],
      levels: [squads === 0 ? 0 : low, high],
      squads,
    };
  });

/** One picker line's worth of a stage: its Normal battle at a glance. */
export interface StagePreview {
  boss: boolean;
  /** Most common enemy colours, at most three; the previewed ones when waves are spawned. */
  colors: string[];
  /** Has a Hard battle with other enemies than Normal. */
  hard: boolean;
  lanes: number;
  /** Lowest and highest enemy level, or null when every wave is spawned. */
  levels: [number, number] | null;
  objective: Objective;
  waves: number;
  /** Status effects some enemies are weak to. */
  weaknesses: string[];
}

const countColors = (battle: Battle): string[] => {
  const counts = new Map<string, number>();
  for (const lane of battle.lanes) {
    for (const wave of summarizeWaves(battle, lane.index)) {
      for (const [color, count] of wave.colors) {
        counts.set(color, (counts.get(color) ?? 0) + count);
      }
    }
  }
  if (counts.size === 0) {
    for (const preview of battle.previews) {
      counts.set(preview.color, (counts.get(preview.color) ?? 0) + 1);
    }
  }
  return [...counts]
    .toSorted((left, right) => right[1] - left[1])
    .slice(0, PREVIEW_COLORS)
    .map(([color]) => color);
};

const levelRange = (battle: Battle): [number, number] | null => {
  let low = Number.POSITIVE_INFINITY;
  let high = 0;
  for (const lane of battle.lanes) {
    for (const wave of summarizeWaves(battle, lane.index)) {
      if (wave.squads > 0) {
        low = Math.min(low, wave.levels[0]);
        high = Math.max(high, wave.levels[1]);
      }
    }
  }
  return high === 0 ? null : [low, high];
};

const PREVIEWS = new Map<string, StagePreview | null>();

/** The stage's Normal battle summarised, cached: the picker lists hundreds of stages. */
export const stagePreview = (stage: Stage): StagePreview | null => {
  const cached = PREVIEWS.get(stage.id);
  if (cached !== undefined) {
    return cached;
  }
  const battle = stageBattle(stage, "Normal");
  const preview: StagePreview | null =
    battle === undefined
      ? null
      : {
          boss: battle.boss,
          colors: countColors(battle),
          hard:
            stage.battles.Hard !== undefined &&
            stage.battles.Hard !== stage.battles.Normal,
          lanes: battle.lanes.length,
          levels: levelRange(battle),
          objective: battle.objective,
          waves: battle.waves.length,
          weaknesses: [
            ...new Set(battle.weaknesses.map((weakness) => weakness.status)),
          ],
        };
  PREVIEWS.set(stage.id, preview);
  return preview;
};
