import { buildingById, familyName } from "@hoh-tools/city-layout/data";
import type { EngineInput, Layout } from "@hoh-tools/city-layout/input";
import { Button } from "@hoh-tools/ui/components/button";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { cn } from "@hoh-tools/ui/lib/utils";
import { Lock, LockOpen, PackagePlus, RotateCw } from "lucide-react";

import { itemFill } from "./colors";
import { tileLabelOf } from "./tile-art";
import { nameOf } from "./use-city-layout";
import type { LayoutEditor } from "./use-layout-editor";

interface StashedGroup {
  buildingId: string;
  count: number;
  /** First unplaced item of the group, for its colour and size. */
  index: number;
}

/** Unplaced items grouped by building, in item order. */
const stashedGroups = (input: EngineInput, layout: Layout): StashedGroup[] => {
  const groups = new Map<string, StashedGroup>();
  for (const [index, item] of input.items.entries()) {
    if (layout.placed[index]) {
      continue;
    }
    const group = groups.get(item.buildingId);
    if (group) {
      group.count += 1;
    } else {
      groups.set(item.buildingId, {
        buildingId: item.buildingId,
        count: 1,
        index,
      });
    }
  }
  return [...groups.values()];
};

/** "Home Average 42": short enough for two chips per row on a phone. */
const shortLabel = (buildingId: string): string => {
  const building = buildingById(buildingId);
  return building ? `${familyName(building)} ${building.lv}` : buildingId;
};

const ChipArt = ({
  buildingId,
  fill,
}: {
  buildingId: string;
  fill: string;
}) => {
  const label = tileLabelOf(buildingById(buildingId));
  return (
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center text-[0.625rem] font-semibold text-white"
      style={{ background: fill }}
    >
      {label.kind === "icon" ? (
        <img
          alt=""
          className="size-5 object-contain"
          height={20}
          src={label.icon}
          width={20}
        />
      ) : null}
      {label.kind === "code" ? label.text : null}
    </span>
  );
};

/** The selected building and what can be done with it, for pointer and touch users. */
const SelectionBar = ({
  editor,
  input,
  layout,
}: {
  editor: LayoutEditor;
  input: EngineInput;
  layout: Layout;
}) => {
  const { selected } = editor;
  if (selected < 0 || !layout.placed[selected]) {
    // Keeps the row's height, so the map doesn't jump when a building gets selected.
    return (
      <p className="border-border text-muted-foreground flex min-h-9 items-center border-t pt-2 text-xs">
        Click a building on the map to select it, or hover one and use the
        shortcuts.
      </p>
    );
  }
  const item = input.items[selected];
  const isPinned = item.lock !== null;
  return (
    <div className="border-border flex min-h-9 flex-wrap items-center gap-2 border-t pt-2 text-xs">
      <span className="min-w-0 truncate">
        Selected: <strong>{nameOf(item.buildingId)}</strong>
        {isPinned ? " (pinned)" : ""}
      </span>
      <div className="ml-auto flex flex-wrap gap-1">
        <Button
          disabled={item.w === item.h}
          onClick={() => {
            editor.rotate(selected);
          }}
          size="sm"
          variant="outline"
        >
          <RotateCw aria-hidden />
          Rotate <kbd className="opacity-60">R</kbd>
        </Button>
        <Button
          onClick={() => {
            editor.togglePin(selected);
          }}
          size="sm"
          variant="outline"
        >
          {isPinned ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
          {isPinned ? "Unpin" : "Pin"} <kbd className="opacity-60">P</kbd>
        </Button>
        <Button
          onClick={() => {
            editor.stash(selected);
          }}
          size="sm"
          variant="outline"
        >
          <PackagePlus aria-hidden />
          Stash <kbd className="opacity-60">S</kbd>
        </Button>
      </div>
    </div>
  );
};

export const InventoryTray = ({
  editor,
  input,
  layout,
}: {
  editor: LayoutEditor;
  input: EngineInput;
  layout: Layout;
}) => {
  const groups = stashedGroups(input, layout);
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const { drag, trayRef } = editor;
  const isDropTarget = drag?.source === "map" && drag.moved;
  return (
    <section
      aria-label="Inventory"
      className={cn(
        "border-border bg-card grid gap-2 border border-dashed p-2 transition-colors motion-reduce:transition-none",
        isDropTarget && "border-primary",
        isDropTarget && drag.overTray && "bg-muted"
      )}
      ref={trayRef}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
        <h2 className="font-medium">Inventory</h2>
        <span className="text-muted-foreground tabular-nums">{total}</span>
        <span className="text-muted-foreground ml-auto">
          {drag?.carry
            ? "Click a free spot to place it · Esc to cancel"
            : "Drag onto the map, or click then click a spot · Continue places the rest"}
        </span>
      </div>
      {groups.length === 0 ? (
        <p className="text-muted-foreground py-1 text-xs">
          Empty. Drag a building here or press <kbd>S</kbd> to stash it.
        </p>
      ) : (
        <ScrollArea
          contentClassName="pr-3"
          viewportClassName="max-h-44 @4xl:max-h-[min(11rem,14cqh)]"
        >
          <ul className="flex flex-wrap gap-1.5">
            {groups.map((group) => (
              <li key={group.buildingId}>
                <button
                  aria-label={`${nameOf(group.buildingId)}, ${group.count} in the inventory. Press Enter to place one.`}
                  className={cn(
                    "border-border bg-background hover:bg-muted focus-visible:ring-ring/50 flex cursor-grab touch-none items-center gap-1.5 border py-0.5 pr-2 pl-0.5 text-xs outline-none select-none focus-visible:ring-2",
                    drag?.source === "inventory" &&
                      input.items[drag.index].buildingId === group.buildingId &&
                      "ring-primary ring-2"
                  )}
                  onClick={(event) => {
                    // Keyboard activation (no pointer): straight onto the first free spot.
                    if (event.detail === 0) {
                      editor.beginFromInventory(group.buildingId);
                    }
                  }}
                  onPointerDown={(event) => {
                    editor.beginFromInventory(group.buildingId, event);
                  }}
                  title={nameOf(group.buildingId)}
                  type="button"
                >
                  <ChipArt
                    buildingId={group.buildingId}
                    fill={itemFill(input.items[group.index])}
                  />
                  <span className="max-w-36 truncate">
                    {shortLabel(group.buildingId)}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    ×{group.count}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
      <SelectionBar editor={editor} input={input} layout={layout} />
    </section>
  );
};
