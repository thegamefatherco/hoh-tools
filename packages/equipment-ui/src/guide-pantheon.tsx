import type { BuildGuide } from "@hoh-tools/equipment/guides";
import {
  highestLevel,
  layerBlock,
  layerPicks,
  nodeLevel,
  pantheonCost,
  pantheonTree,
  resourceName,
  setNodeLevel,
} from "@hoh-tools/equipment/pantheon";
import type {
  PantheonLayer,
  PantheonNode,
  PantheonPicks,
} from "@hoh-tools/equipment/pantheon";
import { Button } from "@hoh-tools/ui/components/button";
import { Toggle } from "@hoh-tools/ui/components/toggle";
import { cn } from "@hoh-tools/ui/lib/utils";
import { Eraser, Minus, Plus } from "lucide-react";

import { ConfirmButton } from "./confirm-button.tsx";
import { GuideSection } from "./guide-section.tsx";
import { blockText, nodeEffect } from "./guide-text.ts";
import { PantheonIcon, ResourceAmount } from "./icons.tsx";
import type { GuideChange } from "./use-guides.ts";

const NODE_ICON_SIZE = 32;

/** What the picks cost together, per resource. */
export const PantheonTotal = ({
  heroId,
  picks,
}: {
  heroId: string;
  picks: PantheonPicks;
}) => {
  const costs = pantheonCost(heroId, picks);
  return costs.length === 0 ? null : (
    <span className="text-muted-foreground inline-flex flex-wrap items-center gap-x-2">
      Total:
      {costs.map(({ amount, resource }) => (
        <ResourceAmount
          amount={amount}
          key={resource}
          name={resourceName(resource)}
          resource={resource}
        />
      ))}
    </span>
  );
};

/** A node's icon, name and effect; with a level it shows what it gives at that level. */
export const NodeText = ({
  level,
  node,
}: {
  level: number;
  node: PantheonNode;
}) => (
  <>
    <PantheonIcon node={node} size={NODE_ICON_SIZE} />
    <span className="grid min-w-0 flex-1 gap-0.5 text-left">
      <span className="font-medium">
        {node.name}
        {node.maxLevel > 1 && level > 0 && (
          <span className="tabular-nums">
            {" "}
            {level}/{node.maxLevel}
          </span>
        )}
      </span>
      <span className="text-muted-foreground font-normal">
        {nodeEffect(node, level)}
      </span>
    </span>
  </>
);

/** What a layer still needs: a warning once it has picks it can't have yet. */
export const BlockNote = ({
  heroId,
  layer,
  picks,
}: {
  heroId: string;
  layer: PantheonLayer;
  picks: PantheonPicks;
}) => {
  const block = layerBlock(heroId, layer, picks);
  return block === null ? null : (
    <span
      className={
        layerPicks(layer, picks) > 0
          ? "text-amber-700 dark:text-amber-400"
          : "text-muted-foreground"
      }
    >
      {blockText(block)}
    </span>
  );
};

/** A node that is either picked or not. */
const NodeToggle = ({
  isAvailable,
  level,
  node,
  onChange,
}: {
  isAvailable: boolean;
  level: number;
  node: PantheonNode;
  onChange: (level: number) => void;
}) => (
  <Toggle
    className="data-pressed:border-primary data-pressed:bg-primary/15 h-full min-h-12 w-full items-start justify-start gap-2 p-2 whitespace-normal"
    disabled={level === 0 && !isAvailable}
    onPressedChange={(pressed) => {
      onChange(pressed ? 1 : 0);
    }}
    pressed={level > 0}
    variant="outline"
  >
    <NodeText level={level} node={node} />
  </Toggle>
);

/** Keeps the keyboard's place on a button that reached its limit. */
const LIMITED = {
  className: "data-disabled:opacity-50",
  focusableWhenDisabled: true,
} as const;

/** A node with several levels. */
const NodeStepper = ({
  highest,
  level,
  node,
  onChange,
}: {
  highest: number;
  level: number;
  node: PantheonNode;
  onChange: (level: number) => void;
}) => (
  <div
    aria-label={node.name}
    className={cn(
      "flex h-full items-start gap-2 border p-2",
      level > 0 ? "border-primary bg-primary/15" : "border-input",
      level === 0 && highest === 0 && "opacity-50"
    )}
    role="group"
  >
    <NodeText level={level} node={node} />
    <span className="flex shrink-0 items-center gap-1">
      <Button
        {...LIMITED}
        aria-label={`Lower ${node.name}`}
        disabled={level === 0}
        onClick={() => {
          onChange(level - 1);
        }}
        size="icon-sm"
        variant="outline"
      >
        <Minus aria-hidden />
      </Button>
      <span aria-live="polite" className="w-5 text-center tabular-nums">
        {level}
      </span>
      <Button
        {...LIMITED}
        aria-label={`Raise ${node.name}`}
        disabled={level >= highest}
        onClick={() => {
          onChange(level + 1);
        }}
        size="icon-sm"
        variant="outline"
      >
        <Plus aria-hidden />
      </Button>
      <Button
        {...LIMITED}
        aria-label={`Max: raise ${node.name} to the highest level`}
        disabled={level >= highest}
        onClick={() => {
          onChange(highest);
        }}
        size="sm"
        variant="ghost"
      >
        Max
      </Button>
    </span>
  </div>
);

const LayerEditor = ({
  heroId,
  layer,
  onChange,
  picks,
}: {
  heroId: string;
  layer: PantheonLayer;
  onChange: (nodeId: string, level: number) => void;
  picks: PantheonPicks;
}) => {
  const used = layerPicks(layer, picks);
  const unit = layer.nodes.some((node) => node.maxLevel > 1) ? "level" : "node";
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3">
        <span className="font-medium">Layer {layer.index}</span>
        <span className="text-muted-foreground tabular-nums">
          {used} of {layer.maxPicks}
        </span>
        <span className="text-muted-foreground inline-flex items-center gap-1">
          <ResourceAmount
            amount={layer.cost.amount}
            name={resourceName(layer.cost.resource)}
            resource={layer.cost.resource}
          />
          per {unit}
        </span>
        <BlockNote heroId={heroId} layer={layer} picks={picks} />
      </div>
      <ul className="grid gap-1.5 @xl:grid-cols-2 @5xl:grid-cols-4">
        {layer.nodes.map((node) => {
          const level = nodeLevel(picks, node.id);
          const highest = highestLevel(heroId, picks, node.id);
          const change = (next: number): void => {
            onChange(node.id, next);
          };
          return (
            <li
              className={cn(node.maxLevel > 1 && "@5xl:col-span-2")}
              key={node.id}
            >
              {node.maxLevel > 1 ? (
                <NodeStepper
                  highest={highest}
                  level={level}
                  node={node}
                  onChange={change}
                />
              ) : (
                <NodeToggle
                  isAvailable={highest > 0}
                  level={level}
                  node={node}
                  onChange={change}
                />
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
};

/** The hero's Pantheon tree, with the game's limits on what can be picked. */
export const PantheonEditor = ({
  guide,
  onChange,
}: {
  guide: BuildGuide;
  onChange: (change: GuideChange) => void;
}) => {
  const { heroId, pantheon } = guide;
  return (
    <GuideSection
      actions={
        Object.keys(pantheon).length > 0 && (
          <ConfirmButton
            confirmLabel="Clear?"
            label="Clear the Pantheon"
            onConfirm={() => {
              onChange((current) => ({ ...current, pantheon: {} }));
            }}
          >
            <Eraser aria-hidden data-icon="inline-start" />
            Clear
          </ConfirmButton>
        )
      }
      meta={<PantheonTotal heroId={heroId} picks={pantheon} />}
      title="Pantheon"
    >
      <ol className="flex flex-col gap-3">
        {pantheonTree(heroId).map((layer) => (
          <LayerEditor
            heroId={heroId}
            key={layer.index}
            layer={layer}
            onChange={(nodeId, level) => {
              onChange((current) => ({
                ...current,
                pantheon: setNodeLevel(heroId, current.pantheon, nodeId, level),
              }));
            }}
            picks={pantheon}
          />
        ))}
      </ol>
    </GuideSection>
  );
};
