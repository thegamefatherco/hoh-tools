/**
 * Names of the game icons the equipment UI shows, shared by `scripts/build-icons.ts` (which
 * converts them) and the UI (which looks them up). Output names are stable ids; source names
 * are the game's file names under `input/icons/`.
 */
import type { Calc } from "./gamedata-types.ts";

/** Output name of a stat icon: "Attack-mul". */
export const statIconName = (stat: string, calc: Calc): string =>
  `${stat}-${calc}`;

/**
 * Game icon files that may picture a stat, best first: the "_percent" icon for a percentage
 * boost, then the plain one, then the other variant as a last resort.
 */
export const statIconCandidates = (stat: string, calc: Calc): string[] => {
  const plain = `icon_unit_stat_${stat}`;
  const percent = `${plain}_percent`;
  return calc === "mul" ? [percent, plain] : [plain, percent];
};

/** Output name of an item icon: "Maori_Hat". */
export const itemIconName = (set: string, slot: string): string =>
  `${set}_${slot}`;
