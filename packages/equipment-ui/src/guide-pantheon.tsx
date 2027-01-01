import type { BuildGuide } from "@hoh-tools/equipment/guides";
import {
  highestLevel,
  layerBlock,
  layerPicks,
  layerSides,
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
import { Eraser, Lock, Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";

import { ConfirmButton } from "./confirm-button.tsx";
import { GuideSection } from "./guide-section.tsx";
import { blockText, nodeEffect } from "./guide-text.ts";
import { PantheonIcon, ResourceAmount } from "./icons.tsx";
import type { GuideChange } from "./use-guides.ts";

const NODE_ICON_SIZE = 32;
/** Narrow enough for the nodes of a row to read as one. */
export const PANTHEON_TREE = "flex w-full max-w-3xl flex-col gap-2";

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

export type NodeState = "available" | "picked" | "unavailable";

const RING: Readonly<Record<NodeState, string>> = {
  available: "border-foreground/40",
  picked: "border-primary",
  unavailable: "border-border",
};

/** A node in its ring; the ring hides the line that runs behind it. */
export const NodeRing = ({
  node,
  state,
}: {
  node: PantheonNode;
  state: NodeState;
}) => (
  <span
    className={cn(
      "bg-background relative block shrink-0 rounded-full border-2",
      RING[state]
    )}
  >
    <span
      className={cn(
        "grid size-11 place-items-center rounded-full",
        state === "picked" && "bg-primary/15",
        state === "available" && "group-hover/toggle:bg-muted"
      )}
    >
      <PantheonIcon
        className={cn(
          "rounded-full",
          state === "unavailable" && "opacity-40 grayscale"
        )}
        node={node}
        size={NODE_ICON_SIZE}
      />
    </span>
  </span>
);

/** A node's name and what it gives, in small text for under its ring. */
export const NodeLabel = ({
  level,
  node,
  state,
}: {
  level: number;
  node: PantheonNode;
  state: NodeState;
}) => (
  <span className="flex w-full min-w-0 flex-col gap-0.5 text-center text-[11px] leading-tight break-words">
    <span
      className={cn(
        "font-medium",
        state === "unavailable" && "text-muted-foreground"
      )}
    >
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
);

/** The line behind a node: towards the middle of the row, and on to a node further out. */
const lineClass = (isOutermost: boolean, side: "left" | "right"): string => {
  if (!isOutermost) {
    return "inset-x-0";
  }
  return side === "left" ? "right-0 left-1/2" : "right-1/2 left-0";
};

/** The middle of a row: the layer's number or a lock, and how many of its picks are used. */
const LayerMiddle = ({
  isBlocked,
  isLast,
  layer,
  used,
}: {
  isBlocked: boolean;
  isLast: boolean;
  layer: PantheonLayer;
  used: number;
}) => (
  <li aria-hidden className="flex flex-col items-center pt-1">
    <span className="grid h-12 place-items-center text-sm font-semibold tabular-nums">
      {isBlocked ? (
        <Lock className="text-muted-foreground size-4" />
      ) : (
        layer.index
      )}
    </span>
    {layer.nodes.length < layer.maxPicks ? (
      <span className="text-muted-foreground tabular-nums">
        {used}/{layer.maxPicks}
      </span>
    ) : (
      <span className="flex gap-1">
        {Array.from({ length: layer.maxPicks }, (_, pick) => (
          <span
            className={cn(
              "size-2 rounded-full border",
              pick < used ? "border-primary bg-primary" : "border-foreground/40"
            )}
            key={pick}
          />
        ))}
      </span>
    )}
    {!isLast && <span className="bg-border mt-2 w-px flex-1" />}
  </li>
);

/** A layer's nodes around its number, where the game places them. */
export const LayerRow = ({
  heroId,
  isLast,
  layer,
  picks,
  renderNode,
}: {
  heroId: string;
  /** No line leads further down. */
  isLast: boolean;
  layer: PantheonLayer;
  picks: PantheonPicks;
  /** What stands on the line, in a column of its own. */
  renderNode: (node: PantheonNode) => ReactNode;
}) => {
  const { left, right } = layerSides(layer);
  const column = (
    node: PantheonNode,
    isOutermost: boolean,
    side: "left" | "right"
  ) => (
    <li
      className={cn(
        "relative min-w-0",
        // A node alone on its side takes the room of two.
        (side === "left" ? left : right).length === 1 && "col-span-2"
      )}
      key={node.id}
    >
      <span
        aria-hidden
        className={cn(
          "bg-border absolute top-7 h-px",
          lineClass(isOutermost, side)
        )}
      />
      {renderNode(node)}
    </li>
  );
  return (
    <ul className="grid grid-cols-[1fr_1fr_2.75rem_1fr_1fr]">
      {left.map((node, index) => column(node, index === 0, "left"))}
      <LayerMiddle
        isBlocked={layerBlock(heroId, layer, picks) !== null}
        isLast={isLast}
        layer={layer}
        used={layerPicks(layer, picks)}
      />
      {right.map((node, index) =>
        column(node, index === right.length - 1, "right")
      )}
    </ul>
  );
};

const nodeState = (level: number, highest: number): NodeState => {
  if (level > 0) {
    return "picked";
  }
  return highest > 0 ? "available" : "unavailable";
};

/** A node that is either picked or not. */
const NodeToggle = ({
  level,
  node,
  onChange,
  state,
}: {
  level: number;
  node: PantheonNode;
  onChange: (level: number) => void;
  state: NodeState;
}) => (
  <Toggle
    className="relative h-full w-full flex-col justify-start gap-1 p-1 whitespace-normal hover:bg-transparent disabled:opacity-100 aria-pressed:bg-transparent"
    disabled={state === "unavailable"}
    onPressedChange={(pressed) => {
      onChange(pressed ? 1 : 0);
    }}
    pressed={level > 0}
  >
    <NodeRing node={node} state={state} />
    <NodeLabel level={level} node={node} state={state} />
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
  state,
}: {
  highest: number;
  level: number;
  node: PantheonNode;
  onChange: (level: number) => void;
  state: NodeState;
}) => (
  <div
    aria-label={node.name}
    className="relative flex flex-col items-center gap-1 p-1"
    role="group"
  >
    <NodeRing node={node} state={state} />
    <NodeLabel level={level} node={node} state={state} />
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
  isLast,
  layer,
  onChange,
  picks,
}: {
  heroId: string;
  isLast: boolean;
  layer: PantheonLayer;
  onChange: (nodeId: string, level: number) => void;
  picks: PantheonPicks;
}) => {
  const unit = layer.nodes.some((node) => node.maxLevel > 1) ? "level" : "node";
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-center gap-x-3">
        <span className="sr-only">
          Layer {layer.index}, {layerPicks(layer, picks)} of {layer.maxPicks}{" "}
          picked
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
      <LayerRow
        heroId={heroId}
        isLast={isLast}
        layer={layer}
        picks={picks}
        renderNode={(node) => {
          const level = nodeLevel(picks, node.id);
          const highest = highestLevel(heroId, picks, node.id);
          const props = {
            level,
            node,
            onChange: (next: number): void => {
              onChange(node.id, next);
            },
            state: nodeState(level, highest),
          };
          return node.maxLevel > 1 ? (
            <NodeStepper {...props} highest={highest} />
          ) : (
            <NodeToggle {...props} />
          );
        }}
      />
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
  const layers = pantheonTree(heroId);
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
      <ol className={PANTHEON_TREE}>
        {layers.map((layer, index) => (
          <LayerEditor
            heroId={heroId}
            isLast={index === layers.length - 1}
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
