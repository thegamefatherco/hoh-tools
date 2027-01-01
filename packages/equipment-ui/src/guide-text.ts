/** Texts shared by the edit and read views of a build. */
import { attributeName } from "@hoh-tools/equipment/data";
import type {
  LineList,
  MatchupKind,
  MatchupList,
} from "@hoh-tools/equipment/guides";
import type { LayerBlock, PantheonNode } from "@hoh-tools/equipment/pantheon";
import type { RelicCost } from "@hoh-tools/equipment/relics";

import { formatStat } from "./format.ts";

export const MATCHUP_TITLES: Readonly<Record<MatchupList, string>> = {
  goodAgainst: "Good against",
  pairedWith: "Best paired with",
  weakAgainst: "Weak against",
};

export const MATCHUP_KIND_LABELS: Readonly<Record<MatchupKind, string>> = {
  class: "Class",
  color: "Colour",
  hero: "Hero",
  unitType: "Unit type",
};

export const LINE_TITLES: Readonly<Record<LineList, string>> = {
  cons: "Cons",
  pros: "Pros",
};

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export const copiesText = ({ copies }: RelicCost): string =>
  copies === 1 ? "1 extra copy" : `${copies} extra copies`;

/** "Defense +2%": what a node gives at a level; without one, what it gives at most. */
export const nodeEffect = (node: PantheonNode, level: number): string => {
  const boosts = node.boosts.map(({ calc, label, stat, values }) => {
    const shown = level > 0 ? level : node.maxLevel;
    const value = formatStat(stat, calc, values[shown - 1] ?? 0);
    return level === 0 && node.maxLevel > 1
      ? `${label} up to ${value}`
      : `${label} ${value}`;
  });
  return [...boosts, node.ability].filter((text) => text !== "").join(" · ");
};

/** Why a layer can't be picked from. */
export const blockText = (block: LayerBlock): string =>
  block.reason === "stars"
    ? `Needs a ${block.stars}-star hero, which this one can't become.`
    : `Pick ${plural(block.missing, "more node")} in layer ${block.layer} first.`;

/** "Attack % or Crit Chance" */
export const mainStatsText = (attributes: readonly string[]): string =>
  attributes.map(attributeName).join(" or ");
