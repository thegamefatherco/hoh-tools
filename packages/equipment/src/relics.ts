/** Relics: who can wear them, their steps and what they cost. */
import type { RelicDef, RelicStep } from "@hoh-tools/gamedata/relics";
import { RELIC_DATA } from "@hoh-tools/gamedata/relics";

export type { RelicDef, RelicStep } from "@hoh-tools/gamedata/relics";

/** Every relic, by name. */
export const RELICS: readonly RelicDef[] = RELIC_DATA.relics;

const RELIC_INDEX = new Map(RELICS.map((relic) => [relic.id, relic]));

export const relicById = (id: string): RelicDef | undefined =>
  RELIC_INDEX.get(id);

export const canWearRelic = (relic: RelicDef, classId: string): boolean =>
  relic.class === null || relic.class === classId;

/** The relics a hero class can wear, best rarity first. */
export const relicsForClass = (classId: string): RelicDef[] =>
  RELICS.filter((relic) => canWearRelic(relic, classId)).toSorted(
    (left, right) => right.rarity - left.rarity
  );

export const lastRelicStep = (relic: RelicDef): number =>
  relic.steps.length - 1;

export interface RelicCost {
  /** Copies consumed, on top of the relic itself. */
  copies: number;
  dust: number;
}

/** What it takes to bring a fresh relic to a step (0 is level 1). */
export const relicCost = (relic: RelicDef, step: number): RelicCost => {
  const cost = { copies: 0, dust: 0 };
  // A step's cost pays for the next one.
  for (const { copies, dust } of relic.steps.slice(0, Math.max(step, 0))) {
    cost.copies += copies;
    cost.dust += dust;
  }
  return cost;
};

/** "Lv 8", or "Lv 11 · Transcended 2". */
export const relicStepLabel = ({ level, transcendence }: RelicStep): string =>
  transcendence === 0
    ? `Lv ${level}`
    : `Lv ${level} · Transcended ${transcendence}`;
