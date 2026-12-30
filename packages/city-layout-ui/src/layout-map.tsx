import {
  buildingById,
  categoryName,
  displayName,
} from "@hoh-tools/city-layout/data";
import type { RawCity } from "@hoh-tools/city-layout/data";
import { formatNumber } from "@hoh-tools/city-layout/format";
import {
  projectedSize,
  projectRect,
  unlockedSet,
} from "@hoh-tools/city-layout/geometry";
import type { Point } from "@hoh-tools/city-layout/geometry";
import type {
  EngineInput,
  EngineItem,
  Layout,
} from "@hoh-tools/city-layout/input";
import {
  effectiveHappiness,
  itemDims,
  pointsToNextTier,
  reaches,
  tierOf,
} from "@hoh-tools/city-layout/scoring";
import type { CitySetup, ViewOptions } from "@hoh-tools/city-layout/setup";
import { Alert, AlertDescription } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { Toggle } from "@hoh-tools/ui/components/toggle";
import { cn } from "@hoh-tools/ui/lib/utils";
import { Lock, Undo2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Dispatch, KeyboardEvent, PointerEvent, ReactNode } from "react";

import { categoryColor, itemFill } from "./colors";
import { EditOverlay } from "./edit-overlay";
import { InventoryTray } from "./inventory-tray";
import { setPin, unpinAll } from "./state";
import type { Action } from "./state";
import { happinessIconUrl, tileLabelOf } from "./tile-art";
import {
  badgeSizeOf,
  fitTileLabel,
  HappinessBadge,
  TileLabel,
} from "./tile-label";
import type { FittedLabel } from "./tile-label";
import type { Evaluation } from "./use-city-layout";
import { useLayoutEditor } from "./use-layout-editor";
import type { LayoutEditor } from "./use-layout-editor";

const PERCENT = 100;
const TOOLTIP_OFFSET = 14;
const TOOLTIP_WIDTH = 288;
const TOP_TIER = 3;
const HAPPINESS_TIERS = [0, 1, 2, 3] as const;
/** Opacity of the black-out over a pinned building. */
const PIN_SHADE = 0.6;
/** The lock on a pinned building, relative to the tile's happiness face size. */
const PIN_ICON_SCALE = 1.4;
/** Opacity of a building's old spot while it is dragged away. */
const DRAGGED_OPACITY = 0.3;

const pointsOf = (corners: Point[]): string =>
  corners.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");

const centerOf = (corners: Point[]): Point => [
  (corners[0][0] + corners[2][0]) / 2,
  (corners[0][1] + corners[2][1]) / 2,
];

interface Hover {
  index: number;
  x: number;
  y: number;
  /** The edge of the map `y` is measured from: the nearer one, so the tooltip stays inside. */
  yEdge: "bottom" | "top";
}

/** What the pointer can do with a building, for its tooltip. */
const hintOf = (item: EngineItem, editing: boolean): string => {
  const pinned = item.lock !== null;
  if (editing) {
    return `${pinned ? "Pinned · " : ""}Drag to move · R rotate · S stash · P ${pinned ? "unpin" : "pin"}`;
  }
  return pinned ? "Pinned · click to unpin" : "Click to pin here";
};

const ItemDetails = ({
  index,
  input,
  layout,
  happiness,
  editing,
}: {
  editing: boolean;
  happiness: number;
  index: number;
  input: EngineInput;
  layout: Layout;
}) => {
  const item = input.items[index];
  const building = buildingById(item.buildingId);
  const tier = tierOf(happiness, item.M);
  const effective = effectiveHappiness(happiness, item.M, input.opts.tiered);
  const lines: ReactNode[] = [];
  if (item.M) {
    const needed = pointsToNextTier(happiness, item.M);
    lines.push(
      `Happiness ${formatNumber(happiness)} / ${formatNumber(item.M)} · tier ${tier}${
        tier < TOP_TIER
          ? ` (needs ${formatNumber(needed)} more for tier ${tier + 1})`
          : ""
      }`
    );
    for (const term of item.terms) {
      const name = categoryName(term.category);
      lines.push(
        term.percent
          ? `${name}: ${formatNumber(PERCENT * term.k * effective)} of ${formatNumber(PERCENT * term.k * item.M)}`
          : `${name}: ${formatNumber(term.base)}/h + ${formatNumber(term.k * effective)}/h bonus`
      );
    }
  }
  if (item.culture) {
    lines.push(
      `Gives culture ${formatNumber(item.culture[1])} · range ${item.culture[0]}`
    );
  }
  return (
    <>
      <span className="font-medium">
        {building ? displayName(building) : item.buildingId}
      </span>
      <span className="font-mono">
        x {layout.px[index] + input.x0}, y {layout.py[index] + input.y0}
      </span>
      <span>
        {item.w}×{item.h}
        {layout.rot[index] ? " (rotated)" : ""}
      </span>
      {lines.map((line, lineIndex) => (
        // oxlint-disable-next-line react/no-array-index-key -- static lines of one tooltip
        <span key={lineIndex}>{line}</span>
      ))}
      <span className="opacity-70">{hintOf(item, editing)}</span>
    </>
  );
};

const LegendDot = ({ color, label }: { color: string; label: string }) => (
  <span className="flex items-center gap-1">
    <span
      aria-hidden
      className="size-2 shrink-0 rounded-full"
      style={{ background: color }}
    />
    {label}
  </span>
);

/** A pinned building: blacked out, with a lock in the middle. */
const PinnedMark = ({ corners, size }: { corners: Point[]; size: number }) => {
  const [cx, cy] = centerOf(corners);
  return (
    <>
      <polygon
        fill="black"
        fillOpacity={PIN_SHADE}
        pointerEvents="none"
        points={pointsOf(corners)}
      />
      <Lock
        aria-hidden
        className="text-white"
        height={size}
        pointerEvents="none"
        width={size}
        x={cx - size / 2}
        y={cy - size / 2}
      />
    </>
  );
};

const MapItem = ({
  corners,
  editing,
  happiness,
  isDragged,
  iso,
  item,
  label,
  onActivate,
  onBlur,
  onFocus,
  onPointerDown,
  onPointerMove,
  rotated,
}: {
  corners: Point[];
  editing: boolean;
  happiness: number;
  /** Being dragged away: its old spot is dimmed. */
  isDragged: boolean;
  iso: boolean;
  item: EngineItem;
  label: FittedLabel;
  /** Click or Enter: pins outside edit mode, selects in edit mode. */
  onActivate: () => void;
  onBlur: () => void;
  onFocus: () => void;
  onPointerDown: (event: PointerEvent<SVGGElement>) => void;
  onPointerMove: (event: PointerEvent<SVGGElement>) => void;
  rotated: number;
}) => {
  const building = buildingById(item.buildingId);
  const [w, h] = itemDims(item, rotated);
  const fill = itemFill(item);
  const hasBadge = Boolean(item.M);
  const tier = tierOf(happiness, item.M);
  const badgeUrl = hasBadge ? happinessIconUrl(Math.max(0, tier)) : null;
  const name = building ? displayName(building) : item.buildingId;
  const tierText = hasBadge ? `, happiness tier ${Math.max(0, tier)}` : "";
  const isPinned = item.lock !== null;
  const pinSize = badgeSizeOf(w, h, iso) * PIN_ICON_SCALE;
  const action = isPinned ? "unpin" : "pin";
  const hint = editing
    ? "Press Enter to select, then arrows to move, R to rotate, S to stash, P to pin."
    : `Press Enter to ${action}.`;
  return (
    <g
      aria-label={`${name}${tierText}${isPinned ? ", pinned" : ""}. ${hint}`}
      className={cn(
        "outline-none",
        editing ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
      )}
      onBlur={onBlur}
      onClick={editing ? undefined : onActivate}
      onFocus={onFocus}
      onKeyDown={(event: KeyboardEvent<SVGGElement>) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onActivate();
        }
      }}
      onPointerDown={editing ? onPointerDown : undefined}
      onPointerLeave={onBlur}
      onPointerMove={onPointerMove}
      opacity={isDragged ? DRAGGED_OPACITY : undefined}
      role="button"
      tabIndex={0}
    >
      <polygon
        fill={fill}
        points={pointsOf(corners)}
        stroke="rgb(0 0 0 / 0.35)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <TileLabel
        center={centerOf(corners)}
        className="fill-white"
        label={label}
      />
      {badgeUrl ? (
        <HappinessBadge
          corners={corners}
          h={h}
          iso={iso}
          url={badgeUrl}
          w={w}
        />
      ) : null}
      {isPinned ? <PinnedMark corners={corners} size={pinSize} /> : null}
    </g>
  );
};

interface CodeKeyEntry {
  code: string;
  name: string;
}

/** One entry per code drawn on the map (names and icons need none), sorted by code. */
const codeKeyOf = (labels: Iterable<FittedLabel>): CodeKeyEntry[] => {
  const byCode = new Map<string, string>();
  for (const { code } of labels) {
    if (code) {
      byCode.set(code.code, code.name);
    }
  }
  return [...byCode]
    .map(([code, name]) => ({ code, name }))
    .toSorted((left, right) => left.code.localeCompare(right.code));
};

const EditButtons = ({ editor }: { editor: LayoutEditor }) => (
  <>
    <Button
      onClick={() => {
        editor.pinAllPlaced();
      }}
      size="sm"
      variant="outline"
    >
      Pin all on map
    </Button>
    <Button
      onClick={() => {
        editor.stashAllUnpinned();
      }}
      size="sm"
      variant="outline"
    >
      Stash all unpinned
    </Button>
    <Button
      aria-label="Undo"
      disabled={!editor.canUndo}
      onClick={() => {
        editor.undo();
      }}
      size="sm"
      title="Undo (⌘/Ctrl+Z)"
      variant="outline"
    >
      <Undo2 aria-hidden />
      Undo
    </Button>
  </>
);

const MapToolbar = ({
  canEdit,
  categories,
  codeKey,
  dispatch,
  editing,
  editor,
  onEditingChange,
  view,
}: {
  canEdit: boolean;
  categories: readonly string[];
  codeKey: readonly CodeKeyEntry[];
  dispatch: Dispatch<Action>;
  editing: boolean;
  editor: LayoutEditor;
  onEditingChange: (editing: boolean) => void;
  view: ViewOptions;
}) => (
  <>
    <div className="flex flex-wrap items-center gap-2">
      <Toggle
        disabled={!canEdit}
        onPressedChange={onEditingChange}
        pressed={editing}
        size="sm"
        title="Edit layout (E)"
        variant="outline"
      >
        {editing ? "Done editing" : "Edit layout"}
        <kbd className="opacity-60">E</kbd>
      </Toggle>
      <Toggle
        onPressedChange={(pressed) => {
          dispatch({ type: "view", view: { iso: pressed } });
        }}
        pressed={view.iso}
        size="sm"
        variant="outline"
      >
        Isometric view
      </Toggle>
      <Toggle
        onPressedChange={(pressed) => {
          dispatch({ type: "view", view: { ranges: pressed } });
        }}
        pressed={view.ranges}
        size="sm"
        variant="outline"
      >
        Culture ranges
      </Toggle>
      <Button
        onClick={() => {
          dispatch({ type: "update-city", update: unpinAll });
        }}
        size="sm"
        variant="outline"
      >
        Unpin all
      </Button>
      {editing ? <EditButtons editor={editor} /> : null}
      <span className="text-muted-foreground text-xs">
        {editing
          ? "Drag to move · R rotate · S stash · P pin · arrows nudge · Esc cancel · ⌘/Ctrl+Z undo"
          : "Hover for details · click a building to pin it for the next run · E to edit"}
      </span>
    </div>
    <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {categories.map((category) => (
        <LegendDot
          color={categoryColor(category)}
          key={category}
          label={categoryName(category)}
        />
      ))}
      <LegendDot color="var(--city-culture)" label="Culture" />
      <LegendDot color="var(--city-plain)" label="No effect" />
      <LegendDot color="var(--city-fixed)" label="Fixed" />
      <span>Number = level</span>
      <span className="flex items-center gap-1">
        Happiness tier
        {HAPPINESS_TIERS.map((tier) => {
          const url = happinessIconUrl(tier);
          return url ? (
            <img
              alt={`tier ${tier}`}
              className="size-4 object-contain"
              height={16}
              key={tier}
              src={url}
              title={`Tier ${tier}`}
              width={16}
            />
          ) : null;
        })}
        0–3
      </span>
    </div>
    {codeKey.length > 0 ? (
      <ul
        aria-label="Building codes"
        className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs"
      >
        {codeKey.map(({ code, name }) => (
          <li key={code}>
            <strong className="text-foreground font-mono">{code}</strong> {name}
          </li>
        ))}
      </ul>
    ) : null}
  </>
);

interface UnplacedGroup {
  count: number;
  name: string;
}

/** Unplaced items as "count × building", in item order. */
const groupUnplaced = (
  input: EngineInput,
  unplaced: readonly number[]
): UnplacedGroup[] => {
  const counts = new Map<string, number>();
  for (const index of unplaced) {
    const { buildingId } = input.items[index];
    counts.set(buildingId, (counts.get(buildingId) ?? 0) + 1);
  }
  return [...counts].map(([buildingId, count]) => {
    const building = buildingById(buildingId);
    return { count, name: building ? displayName(building) : buildingId };
  });
};

const MapMessages = ({
  isPreview,
  unplaced,
}: {
  isPreview: boolean;
  unplaced: readonly UnplacedGroup[];
}) => {
  const total = unplaced.reduce((sum, group) => sum + group.count, 0);
  return (
    <>
      {total > 0 ? (
        <Alert>
          <AlertDescription className="text-foreground grid gap-1.5">
            <p>
              <strong>
                {total} building{total > 1 ? "s aren't" : " isn't"} on the map
                (in the inventory).
              </strong>{" "}
              <strong>Continue</strong> places them where they fit. If they
              still don't fit, unlock more expansions, allow rotation, or remove
              buildings.
            </p>
            <ScrollArea viewportClassName="max-h-24">
              <ul className="grid gap-x-4 gap-y-0.5 pr-3 sm:grid-cols-2">
                {unplaced.map(({ count, name }) => (
                  <li key={name}>
                    <span className="tabular-nums">{count}</span> × {name}
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </AlertDescription>
        </Alert>
      ) : null}
      {isPreview ? (
        <p aria-live="polite" className="text-muted-foreground text-xs">
          Live preview of the best layout so far…
        </p>
      ) : null}
    </>
  );
};

const TerrainLayer = ({
  city,
  fixedLabels,
  input,
  iso,
  unlocked,
}: {
  city: RawCity;
  /** Fitted labels of `input.fixed`, by index. */
  fixedLabels: readonly FittedLabel[];
  input: EngineInput;
  iso: boolean;
  unlocked: ReadonlySet<string>;
}) => {
  const { H, x0, y0 } = input;
  const quad = (x: number, y: number, w: number, h: number): Point[] =>
    projectRect(x, y, w, h, H, 1, iso);
  const gridPath = useMemo(() => {
    const segments: string[] = [];
    for (const expansion of city.exp) {
      if (unlocked.has(expansion.n)) {
        const ex = expansion.x - x0;
        const ey = expansion.y - y0;
        for (let step = 1; step < city.size; step += 1) {
          const vertical = projectRect(ex + step, ey, 0, city.size, H, 1, iso);
          const horizontal = projectRect(
            ex,
            ey + step,
            city.size,
            0,
            H,
            1,
            iso
          );
          segments.push(
            `M${pointsOf([vertical[0]])}L${pointsOf([vertical[3]])}`,
            `M${pointsOf([horizontal[0]])}L${pointsOf([horizontal[1]])}`
          );
        }
      }
    }
    return segments.join("");
  }, [city, unlocked, x0, y0, H, iso]);

  return (
    <>
      {city.exp.map((expansion) => {
        const isOn = unlocked.has(expansion.n);
        let fill = "var(--city-locked)";
        if (isOn) {
          fill = expansion.w ? "var(--city-water)" : "var(--city-land)";
        }
        return (
          <polygon
            fill={fill}
            fillOpacity={isOn ? 1 : 0.35}
            key={expansion.n}
            points={pointsOf(
              quad(expansion.x - x0, expansion.y - y0, city.size, city.size)
            )}
          />
        );
      })}
      <path
        className="stroke-foreground"
        d={gridPath}
        fill="none"
        strokeOpacity={0.07}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {city.exp
        .filter((expansion) => unlocked.has(expansion.n))
        .map((expansion) => (
          <polygon
            className="stroke-foreground"
            fill="none"
            key={`border-${expansion.n}`}
            points={pointsOf(
              quad(expansion.x - x0, expansion.y - y0, city.size, city.size)
            )}
            strokeOpacity={0.18}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      {input.areas.map((area, index) => (
        <polygon
          fill="var(--city-culture)"
          fillOpacity={0.18}
          // oxlint-disable-next-line react/no-array-index-key -- areas have no id and never reorder
          key={index}
          points={pointsOf(quad(area.x, area.y, area.w, area.h))}
        />
      ))}
      {input.fixed.map((fixed, index) => {
        const corners = quad(fixed.x, fixed.y, fixed.w, fixed.h);
        return (
          <g key={`${fixed.buildingId}-${fixed.x}-${fixed.y}`}>
            <polygon fill="var(--city-fixed)" points={pointsOf(corners)} />
            <TileLabel
              center={centerOf(corners)}
              className="fill-background"
              label={fixedLabels[index]}
            />
          </g>
        );
      })}
    </>
  );
};

const HoverOverlay = ({
  hovered,
  input,
  iso,
  layout,
  showRanges,
}: {
  hovered: number;
  input: EngineInput;
  iso: boolean;
  layout: Layout;
  showRanges: boolean;
}) => {
  const quad = (x: number, y: number, w: number, h: number): Point[] =>
    projectRect(x, y, w, h, input.H, 1, iso);
  const reachOf = (index: number): Point[] | null => {
    const item = input.items[index];
    if (!item.culture || !layout.placed[index]) {
      return null;
    }
    const [w, h] = itemDims(item, layout.rot[index]);
    const [range] = item.culture;
    return quad(
      layout.px[index] - range,
      layout.py[index] - range,
      w + 2 * range,
      h + 2 * range
    );
  };
  const ranges: number[] = [];
  if (showRanges) {
    for (const [index, item] of input.items.entries()) {
      if (item.culture && layout.placed[index]) {
        ranges.push(index);
      }
    }
  }
  if (hovered >= 0 && !ranges.includes(hovered)) {
    ranges.push(hovered);
  }
  const sourcesOfHovered =
    hovered >= 0 && input.items[hovered].M
      ? input.items
          .map((_item, index) => index)
          .filter((index) => reaches(input, layout, index, hovered))
      : [];
  return (
    <>
      {ranges.map((index) => {
        const reach = reachOf(index);
        return reach ? (
          <polygon
            fill="none"
            key={`reach-${index}`}
            pointerEvents="none"
            points={pointsOf(reach)}
            stroke="var(--city-culture)"
            strokeDasharray="5 4"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        ) : null;
      })}
      {sourcesOfHovered.map((index) => {
        const [w, h] = itemDims(input.items[index], layout.rot[index]);
        return (
          <polygon
            fill="none"
            key={`source-${index}`}
            pointerEvents="none"
            points={pointsOf(quad(layout.px[index], layout.py[index], w, h))}
            stroke="var(--city-highlight)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      {hovered >= 0 ? (
        <polygon
          fill="none"
          pointerEvents="none"
          points={pointsOf(
            quad(
              layout.px[hovered],
              layout.py[hovered],
              ...itemDims(input.items[hovered], layout.rot[hovered])
            )
          )}
          stroke="var(--city-highlight)"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </>
  );
};

/** The layout map, with hover details, pinning and view toggles. */
// oxlint-disable-next-line max-lines-per-function, complexity -- the map wires hover, pinning and edit mode together
export const LayoutMap = ({
  categories,
  city,
  dispatch,
  editing,
  evaluation,
  input,
  isPreview,
  onEditingChange,
  onNotice,
  running,
  setup,
  view,
}: {
  /** Categories shown in the legend (weight > 0), in display order. */
  categories: readonly string[];
  city: RawCity;
  dispatch: Dispatch<Action>;
  editing: boolean;
  evaluation: Evaluation;
  input: EngineInput;
  isPreview: boolean;
  onEditingChange: (editing: boolean) => void;
  onNotice: (message: string) => void;
  /** A search is running: edit mode is off. */
  running: boolean;
  setup: CitySetup;
  view: ViewOptions;
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const { iso } = view;
  const { H, x0, y0 } = input;
  const size = projectedSize(input, 1, iso);
  const quad = (x: number, y: number, w: number, h: number): Point[] =>
    projectRect(x, y, w, h, H, 1, iso);

  const unlocked = useMemo(
    () => unlockedSet(city, setup.unlocked),
    [city, setup.unlocked]
  );
  const ready = evaluation.kind === "ready" ? evaluation : null;
  const layout = ready?.layout;
  const happiness = ready?.report.happiness ?? [];

  const togglePin = (index: number): void => {
    if (!layout) {
      return;
    }
    const item = input.items[index];
    const pin: [number, number, number] | null = item.lock
      ? null
      : [layout.px[index] + x0, layout.py[index] + y0, layout.rot[index]];
    dispatch({
      type: "update-city",
      update: setPin(item.row, item.index, pin),
    });
    onNotice(pin ? "Pinned: it stays here on the next run." : "Unpinned.");
  };

  const trackPointer = (
    index: number,
    event: PointerEvent<SVGGElement>
  ): void => {
    const bounds = wrapperRef.current?.getBoundingClientRect();
    if (!bounds) {
      return;
    }
    const x = Math.min(
      event.clientX - bounds.left + TOOLTIP_OFFSET,
      Math.max(0, bounds.width - TOOLTIP_WIDTH)
    );
    const top = event.clientY - bounds.top;
    const isLowerHalf = top > bounds.height / 2;
    setHover({
      index,
      x,
      y: (isLowerHalf ? bounds.height - top : top) + TOOLTIP_OFFSET,
      yEdge: isLowerHalf ? "bottom" : "top",
    });
  };

  const hovered = hover && layout?.placed[hover.index] ? hover.index : -1;
  const editor = useLayoutEditor({
    dispatch,
    editing,
    hovered,
    input,
    iso,
    layout: layout ?? null,
    onNotice,
    setEditing: onEditingChange,
    setup,
  });
  const { drag, svgRef } = editor;

  const fixedLabels = useMemo(
    () =>
      input.fixed.map((fixed) =>
        fitTileLabel(
          tileLabelOf(buildingById(fixed.buildingId)),
          fixed.w,
          fixed.h,
          false,
          iso
        )
      ),
    [input, iso]
  );
  /** Fitted labels of the placed items, by index (null when not placed). */
  const itemLabels = useMemo(
    () =>
      input.items.map((item, index) =>
        layout?.placed[index]
          ? fitTileLabel(
              tileLabelOf(buildingById(item.buildingId)),
              ...itemDims(item, layout.rot[index]),
              Boolean(item.M),
              iso
            )
          : null
      ),
    [input, iso, layout]
  );
  const codeKey = useMemo(
    () =>
      codeKeyOf([
        ...fixedLabels,
        ...itemLabels.filter((label): label is FittedLabel => label !== null),
      ]),
    [fixedLabels, itemLabels]
  );

  const unplaced =
    editing || !ready ? [] : groupUnplaced(input, ready.report.unplaced);

  return (
    <div className="flex flex-col gap-3 @4xl:flex-1">
      <MapToolbar
        canEdit={!running}
        categories={categories}
        codeKey={codeKey}
        dispatch={dispatch}
        editing={editing}
        editor={editor}
        onEditingChange={onEditingChange}
        view={view}
      />
      <MapMessages isPreview={isPreview} unplaced={unplaced} />
      {editing && layout ? (
        <InventoryTray editor={editor} input={input} layout={layout} />
      ) : null}
      <div className="relative @4xl:min-h-64 @4xl:flex-1" ref={wrapperRef}>
        <svg
          aria-label={editing ? "City layout map, editing" : "City layout map"}
          className={cn(
            "mx-auto block h-auto max-h-[calc(100svh-6rem)] w-full @4xl:absolute @4xl:inset-0 @4xl:h-full @4xl:max-h-none",
            editing && "touch-none select-none"
          )}
          onPointerDown={(event) => {
            // A press on empty ground clears the selection (buildings stop the event).
            if (editing && !drag && event.target === event.currentTarget) {
              editor.select(-1);
            }
          }}
          ref={svgRef}
          role="group"
          viewBox={`0 0 ${size.width} ${size.height}`}
        >
          <TerrainLayer
            city={city}
            fixedLabels={fixedLabels}
            input={input}
            iso={iso}
            unlocked={unlocked}
          />
          {layout
            ? input.items.map((item, index) => {
                const label = itemLabels[index];
                return layout.placed[index] && label ? (
                  <MapItem
                    corners={quad(
                      layout.px[index],
                      layout.py[index],
                      ...itemDims(item, layout.rot[index])
                    )}
                    editing={editing}
                    happiness={happiness[index]}
                    isDragged={
                      drag?.index === index && (drag.moved || drag.carry)
                    }
                    iso={iso}
                    item={item}
                    // oxlint-disable-next-line react/no-array-index-key -- items are identified by position in the list
                    key={index}
                    label={label}
                    onBlur={() => {
                      setHover(null);
                    }}
                    onFocus={() => {
                      setHover({ index, x: 0, y: 0, yEdge: "top" });
                    }}
                    onActivate={() => {
                      if (editing) {
                        editor.select(index);
                      } else {
                        togglePin(index);
                      }
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      editor.beginDrag(index, event);
                    }}
                    onPointerMove={(event) => {
                      trackPointer(index, event);
                    }}
                    rotated={layout.rot[index]}
                  />
                ) : null;
              })
            : null}
          {layout ? (
            <HoverOverlay
              hovered={hovered}
              input={input}
              iso={iso}
              layout={layout}
              showRanges={view.ranges}
            />
          ) : null}
          {editing && layout ? (
            <EditOverlay
              drag={drag}
              input={input}
              iso={iso}
              layout={layout}
              selected={editor.selected}
            />
          ) : null}
        </svg>
        {ready ? null : (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <p className="bg-background/85 text-muted-foreground border-border border px-3 py-2 text-center text-xs">
              Set up your city and press{" "}
              <strong className="text-foreground">Optimize</strong>.
            </p>
          </div>
        )}
        {layout && hover && hovered >= 0 && !drag ? (
          <div
            className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-none absolute z-10 grid gap-0.5 px-3 py-2 text-xs shadow-md ring-1"
            role="tooltip"
            style={{
              left: hover.x,
              width: TOOLTIP_WIDTH,
              [hover.yEdge]: hover.y,
            }}
          >
            <ItemDetails
              editing={editing}
              happiness={happiness[hovered]}
              index={hovered}
              input={input}
              layout={layout}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
};
