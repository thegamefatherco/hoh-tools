/** Icon names shared by `scripts/build-icons.ts` and the UI. */
import type { Calc } from "@hoh-tools/gamedata/equipment";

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
