import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ageLabel,
  baseName,
  buildingById,
  cultureOf,
  displayName,
  hasCulture,
  levelSiblings,
  limitOf,
} from "@hoh-tools/city-layout/data";
import type { RawBuilding, RawCity } from "@hoh-tools/city-layout/data";
import {
  isEmptyQuery,
  matchesQuery,
  parseQuery,
} from "@hoh-tools/city-layout/query";
import type { CitySetup, InventoryRow } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import { Input } from "@hoh-tools/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hoh-tools/ui/components/select";
import { VirtualSpacer } from "@hoh-tools/ui/components/virtual-list";
import { useVirtualGrid } from "@hoh-tools/ui/hooks/use-virtual-grid";
import type { VirtualItemProps } from "@hoh-tools/ui/hooks/use-virtual-grid";
import { cn } from "@hoh-tools/ui/lib/utils";
import { GripVertical, Lock, X } from "lucide-react";
import { useCallback, useDeferredValue, useId, useMemo, useState } from "react";
import type { ComponentProps, Dispatch } from "react";

import { footprintText } from "./building-picker";
import { effectText } from "./describe";
import { QueryHint } from "./query-hint";
import {
  changeLevel,
  orderedRows,
  removeRow,
  reorderRows,
  setCultureOverride,
  setQuantity,
  unpinRow,
} from "./state";
import type { Action } from "./state";

/** Pointer travel before a drag starts, so clicks on the handle stay clicks. */
const DRAG_DISTANCE = 4;
/** About the height of a row, before it is measured. */
const ROW_HEIGHT = 90;

const numberFrom = (text: string): number => {
  const value = Number(text);
  return Number.isFinite(value) ? value : 0;
};

const pinnedCount = (row: InventoryRow): number =>
  (row.locks ?? []).slice(0, row.qty).filter(Boolean).length;

/** Rows render as the list scrolls, also during a drag: measure the new ones too. */
const MEASURING = {
  droppable: { strategy: MeasuringStrategy.Always },
} as const;

const levelLabel = (building: RawBuilding): string => {
  const level = building.lv === null ? baseName(building) : `Lv ${building.lv}`;
  return building.a ? `${level} · ${ageLabel(building.a)}` : level;
};

const LevelSelect = ({
  building,
  cityId,
  name,
  onChange,
}: {
  building: RawBuilding;
  cityId: string;
  name: string;
  onChange: (id: string) => void;
}) => {
  const levels = useMemo(
    () => levelSiblings(building, cityId),
    [building, cityId]
  );
  if (levels.length < 2) {
    return null;
  }
  return (
    <Select
      onValueChange={(next) => {
        if (next) {
          onChange(next);
        }
      }}
      value={building.id}
    >
      <SelectTrigger
        aria-label={`Level of ${name}`}
        className="h-7 max-w-full min-w-0"
        size="sm"
      >
        <SelectValue>
          {(id: string) => {
            const current = buildingById(id);
            return current ? levelLabel(current) : id;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="w-max min-w-(--anchor-width)">
        {levels.map((level) => (
          <SelectItem key={level.id} value={level.id}>
            {levelLabel(level)}{" "}
            <span className="text-muted-foreground font-mono">
              {footprintText(level)}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const CultureInputs = ({
  culture,
  dispatch,
  index,
}: {
  culture: [number, number];
  dispatch: Dispatch<Action>;
  index: number;
}) => (
  <div className="flex flex-wrap items-center gap-2 text-xs">
    <label className="flex items-center gap-1">
      <span className="text-muted-foreground">Points</span>
      <Input
        className="h-7 w-20"
        inputMode="numeric"
        min={0}
        onChange={(event) => {
          dispatch({
            type: "update-city",
            update: setCultureOverride(index, [
              culture[0],
              numberFrom(event.target.value),
            ]),
          });
        }}
        type="number"
        value={culture[1]}
      />
    </label>
    <label className="flex items-center gap-1">
      <span className="text-muted-foreground">Range</span>
      <Input
        className="h-7 w-14"
        inputMode="numeric"
        min={0}
        onChange={(event) => {
          dispatch({
            type: "update-city",
            update: setCultureOverride(index, [
              Math.max(0, Math.round(numberFrom(event.target.value))),
              culture[1],
            ]),
          });
        }}
        type="number"
        value={culture[0]}
      />
    </label>
  </div>
);

const InventoryEntry = ({
  canReorder,
  cityId,
  dispatch,
  index,
  itemProps,
  onNotice,
  row,
  setup,
}: {
  canReorder: boolean;
  cityId: string;
  dispatch: Dispatch<Action>;
  index: number;
  itemProps: ComponentProps<"li"> & VirtualItemProps;
  onNotice: (message: string) => void;
  row: InventoryRow;
  setup: CitySetup;
}) => {
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ disabled: !canReorder, id: row.id });
  const { ref: measureRef } = itemProps;
  const attach = useCallback(
    (element: HTMLLIElement | null) => {
      setNodeRef(element);
      measureRef?.(element);
    },
    [measureRef, setNodeRef]
  );
  const building = buildingById(row.id);
  if (!building) {
    return null;
  }
  const limit = limitOf(building);
  const culture = row.cul ?? cultureOf(building) ?? [0, 0];
  const pinned = pinnedCount(row);
  const name = displayName(building);
  const age = building.a ? ageLabel(building.a) : "";

  return (
    <li
      {...itemProps}
      className={cn(
        "border-border bg-card grid grid-cols-[auto_1fr_auto_auto] items-start gap-2 border-b py-2 last:border-b-0",
        isDragging && "relative z-10 opacity-80 shadow-md"
      )}
      ref={attach}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        aria-label={
          canReorder
            ? `Reorder ${name}`
            : `Reorder ${name} (clear the filter to reorder)`
        }
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mt-0.5 cursor-grab touch-none outline-none focus-visible:ring-2 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
        disabled={!canReorder}
        ref={setActivatorNodeRef}
        title={canReorder ? undefined : "Clear the filter to reorder"}
        type="button"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <div className="grid min-w-0 gap-1">
        <span className="flex flex-wrap items-baseline gap-x-1.5 text-xs">
          <span className="font-medium">{baseName(building)}</span>
          {age ? <span className="text-muted-foreground">{age}</span> : null}
          <span className="text-muted-foreground font-mono">
            {footprintText(building)}
          </span>
          {pinned > 0 ? (
            <Button
              aria-label={`Unpin all ${name}`}
              className="text-muted-foreground h-5 gap-1 px-1"
              onClick={() => {
                dispatch({ type: "update-city", update: unpinRow(index) });
                onNotice("Unpinned.");
              }}
              size="xs"
              title="Pinned on the map: click to unpin all"
              variant="ghost"
            >
              <Lock />
              <span className="font-mono tabular-nums">
                {pinned}/{row.qty}
              </span>
            </Button>
          ) : null}
        </span>
        <LevelSelect
          building={building}
          cityId={cityId}
          name={name}
          onChange={(id) => {
            const change = changeLevel(setup, index, id);
            dispatch({
              type: "update-city",
              update: (current) => changeLevel(current, index, id).setup,
            });
            if (change.notice) {
              onNotice(change.notice);
            }
          }}
        />
        {hasCulture(building) ? (
          <CultureInputs culture={culture} dispatch={dispatch} index={index} />
        ) : (
          <span className="text-muted-foreground text-xs">
            {effectText(building)}
          </span>
        )}
        {limit ? (
          <span className="text-muted-foreground text-xs">
            max {limit.max} per city
          </span>
        ) : null}
      </div>
      <Input
        aria-label={`Quantity of ${name}`}
        className="h-7 w-16"
        inputMode="numeric"
        max={limit?.max}
        min={0}
        onChange={(event) => {
          dispatch({
            type: "update-city",
            update: setQuantity(index, numberFrom(event.target.value)),
          });
        }}
        type="number"
        value={row.qty}
      />
      <Button
        aria-label={`Remove ${name}`}
        onClick={() => {
          dispatch({ type: "update-city", update: removeRow(index) });
        }}
        size="icon-sm"
        variant="ghost"
      >
        <X />
      </Button>
    </li>
  );
};

/** The buildings added to the city: filterable, reorderable (display only), editable. */
export const InventoryList = ({
  city,
  dispatch,
  onNotice,
  setup,
}: {
  city: RawCity;
  dispatch: Dispatch<Action>;
  onNotice: (message: string) => void;
  setup: CitySetup;
}) => {
  const filterId = useId();
  const [filter, setFilter] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const deferredFilter = useDeferredValue(filter);
  const query = useMemo(() => parseQuery(deferredFilter), [deferredFilter]);
  const isFiltered = !isEmptyQuery(query);
  const rows = useMemo(() => orderedRows(setup), [setup]);
  const shown = useMemo(
    () =>
      rows.filter(({ row }) => {
        const building = buildingById(row.id);
        return (
          building !== undefined &&
          matchesQuery(query, building, { pinned: pinnedCount(row) })
        );
      }),
    [rows, query]
  );
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: DRAG_DISTANCE },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const { entries, itemProps, listProps } = useVirtualGrid({
    count: shown.length,
    estimateRowHeight: ROW_HEIGHT,
    getKey: useCallback((index: number) => shown[index]?.row.id ?? "", [shown]),
    keepKey: draggedId,
  });

  const handleDragEnd = ({ active, over }: DragEndEvent): void => {
    setDraggedId(null);
    if (over && active.id !== over.id) {
      dispatch({
        type: "update-city",
        update: reorderRows(String(active.id), String(over.id)),
      });
    }
  };

  if (setup.inv.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        No buildings yet. Pick one above.
      </p>
    );
  }

  return (
    <div className="grid gap-1.5">
      <label className="sr-only" htmlFor={filterId}>
        Filter added buildings
      </label>
      <Input
        className="h-7"
        id={filterId}
        onChange={(event) => {
          setFilter(event.target.value);
        }}
        placeholder="Filter added: is:pinned type:home level:<30"
        type="search"
        value={filter}
      />
      {isFiltered || query.errors.length > 0 ? (
        <QueryHint
          errors={query.errors}
          summary={`${shown.length} of ${rows.length} shown · clear the filter to reorder`}
        />
      ) : null}
      <DndContext
        collisionDetection={closestCenter}
        measuring={MEASURING}
        onDragCancel={() => {
          setDraggedId(null);
        }}
        onDragEnd={handleDragEnd}
        onDragStart={({ active }) => {
          setDraggedId(String(active.id));
        }}
        sensors={sensors}
      >
        <SortableContext
          items={shown.map(({ row }) => row.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="grid" {...listProps}>
            {entries.map((entry) => {
              if (entry.kind === "spacer") {
                return <VirtualSpacer height={entry.height} key={entry.key} />;
              }
              const { index, row } = shown[entry.index];
              return (
                <InventoryEntry
                  canReorder={!isFiltered}
                  cityId={city.id}
                  dispatch={dispatch}
                  index={index}
                  itemProps={{
                    "aria-posinset": entry.index + 1,
                    "aria-setsize": shown.length,
                    ...itemProps(entry.index),
                  }}
                  key={row.id}
                  onNotice={onNotice}
                  row={row}
                  setup={setup}
                />
              );
            })}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
};
