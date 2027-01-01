/** The Pantheon tree of a hero: which nodes can be picked, and what they cost. */
import type { PantheonLayer, PantheonNode } from "@hoh-tools/gamedata/pantheon";
import { PANTHEON_DATA } from "@hoh-tools/gamedata/pantheon";

import { heroById } from "./data.ts";

export type {
  PantheonBoost,
  PantheonLayer,
  PantheonNode,
} from "@hoh-tools/gamedata/pantheon";

/** Levels by node id; nodes left out are not picked. */
export type PantheonPicks = Readonly<Record<string, number>>;

const NO_LAYERS: readonly PantheonLayer[] = [];

/** The layers of a hero's tree, first layer first. */
export const pantheonTree = (heroId: string): readonly PantheonLayer[] =>
  PANTHEON_DATA.trees[heroById(heroId)?.class ?? ""] ?? NO_LAYERS;

/** The most stars a hero can have, starring up included. */
export const maxStars = (heroId: string): number =>
  Math.max(
    heroById(heroId)?.rarity ?? 0,
    PANTHEON_DATA.starUpRarity[heroId] ?? 0
  );

/** "Orichalcum Shard" for "orichalcum_shard". */
export const resourceName = (resource: string): string =>
  PANTHEON_DATA.resources[resource] ?? resource;

export const nodeLevel = (picks: PantheonPicks, nodeId: string): number =>
  picks[nodeId] ?? 0;

/**
 * A layer's nodes as the game places them around the middle: 3 and 1 to the left, 2 and 4 to the
 * right. Nodes come sorted by position, which starts at 1.
 */
export const layerSides = ({
  nodes,
}: PantheonLayer): { left: PantheonNode[]; right: PantheonNode[] } => ({
  left: nodes.filter((_, index) => index % 2 === 0).toReversed(),
  right: nodes.filter((_, index) => index % 2 === 1),
});

/** Picks used in a layer: its nodes' levels together. */
export const layerPicks = (
  layer: PantheonLayer,
  picks: PantheonPicks
): number =>
  layer.nodes.reduce((total, node) => total + nodeLevel(picks, node.id), 0);

const pickedNodes = (layer: PantheonLayer, picks: PantheonPicks): number =>
  layer.nodes.filter((node) => nodeLevel(picks, node.id) > 0).length;

/** Why nothing can be picked in a layer. */
export type LayerBlock =
  /** The hero never has enough stars. */
  | { reason: "stars"; stars: number }
  /** The layer before needs more nodes. */
  | { layer: number; missing: number; reason: "before" };

export const layerBlock = (
  heroId: string,
  layer: PantheonLayer,
  picks: PantheonPicks
): LayerBlock | null => {
  if (maxStars(heroId) < layer.minRarity) {
    return { reason: "stars", stars: layer.minRarity };
  }
  const before = pantheonTree(heroId).find(
    ({ index }) => index === layer.index - 1
  );
  const missing =
    before === undefined ? 0 : layer.needsBefore - pickedNodes(before, picks);
  return missing > 0
    ? { layer: layer.index - 1, missing, reason: "before" }
    : null;
};

const layerOf = (
  heroId: string,
  nodeId: string
): { layer: PantheonLayer; node: PantheonNode } | null => {
  for (const layer of pantheonTree(heroId)) {
    const node = layer.nodes.find(({ id }) => id === nodeId);
    if (node !== undefined) {
      return { layer, node };
    }
  }
  return null;
};

/** The highest level a node can have now, given the other picks of its layer. */
export const highestLevel = (
  heroId: string,
  picks: PantheonPicks,
  nodeId: string
): number => {
  const found = layerOf(heroId, nodeId);
  if (found === null) {
    return 0;
  }
  const { layer, node } = found;
  const level = nodeLevel(picks, nodeId);
  if (layerBlock(heroId, layer, picks) !== null) {
    return level;
  }
  const room = layer.maxPicks - layerPicks(layer, picks) + level;
  return Math.min(node.maxLevel, room);
};

/**
 * The picks with a node at a level (0 removes it), held to what the game allows. Deeper layers
 * keep their picks when one they need is removed, so that it can be swapped for another.
 */
export const setNodeLevel = (
  heroId: string,
  picks: PantheonPicks,
  nodeId: string,
  level: number
): PantheonPicks => {
  const next = Math.min(
    Math.max(Math.trunc(level), 0),
    highestLevel(heroId, picks, nodeId)
  );
  const others = Object.fromEntries(
    Object.entries(picks).filter(([id]) => id !== nodeId)
  );
  return next === 0 ? others : { ...others, [nodeId]: next };
};

export interface ResourceCost {
  amount: number;
  resource: string;
}

/** What the picks cost together, one entry per resource in the order the layers need them. */
export const pantheonCost = (
  heroId: string,
  picks: PantheonPicks
): ResourceCost[] => {
  const totals = new Map<string, number>();
  for (const layer of pantheonTree(heroId)) {
    const { amount, resource } = layer.cost;
    const cost = amount * layerPicks(layer, picks);
    if (cost > 0) {
      totals.set(resource, (totals.get(resource) ?? 0) + cost);
    }
  }
  return [...totals].map(([resource, amount]) => ({ amount, resource }));
};
