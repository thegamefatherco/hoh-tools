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
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { RawCity } from "@hoh-tools/city-layout/data";
import { isEmptyQuery, parseQuery } from "@hoh-tools/city-layout/query";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { DataTableListToolbar } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableVirtual } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { Input } from "@hoh-tools/ui/components/input";
import { useDataTable } from "@hoh-tools/ui/hooks/use-data-table";
import {
  facetCounts,
  withPresentOptions,
} from "@hoh-tools/ui/lib/facet-counts";
import { useDeferredValue, useMemo, useState } from "react";
import type { Dispatch } from "react";

import {
  BUILDING_COLUMNS,
  BUILDING_HIDDEN_COLUMNS,
  BUILDING_MAIN_FILTERS,
  BUILDING_MORE_FILTERS,
  BUILDING_SORTS,
} from "./building-columns";
import { BuildingListContext, SortableBuildingRow } from "./building-row";
import { BUILDING_VALUES, buildingRows } from "./building-rows";
import type { BuildingRow } from "./building-rows";
import { QueryHint } from "./query-hint";
import { reorderRows } from "./state";
import type { Action } from "./state";

/** Pointer travel before a drag starts, so clicks on the handle stay clicks. */
const DRAG_DISTANCE = 4;
/** About the height of a row, before it is measured. */
const ROW_HEIGHT = 90;
const INITIAL_STATE = { columnVisibility: BUILDING_HIDDEN_COLUMNS };

/** Rows render as the list scrolls, also during a drag: measure the new ones too. */
const MEASURING = {
  droppable: { strategy: MeasuringStrategy.Always },
} as const;

const rowIdOf = ({ row }: BuildingRow): string => row.id;

/** The buildings added to the city: filterable, sortable, reorderable (display only), editable. */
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
  const [filter, setFilter] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const deferredFilter = useDeferredValue(filter);
  const query = useMemo(() => parseQuery(deferredFilter), [deferredFilter]);
  const rows = useMemo(() => buildingRows(setup, query), [setup, query]);
  const facets = useMemo(() => facetCounts(rows, BUILDING_VALUES), [rows]);
  const { table } = useDataTable({
    columns: useMemo(
      () => withPresentOptions(BUILDING_COLUMNS, facets),
      [facets]
    ),
    data: rows,
    enableHiding: false,
    facets,
    getRowId: rowIdOf,
    initialState: INITIAL_STATE,
  });
  const { columnFilters, sorting } = table.state;
  const isFiltered = !isEmptyQuery(query) || columnFilters.length > 0;
  const canReorder = !isFiltered && sorting.length === 0;
  const isSortedByQuantity = sorting.some(({ id }) => id === "quantity");
  const { rows: shown } = table.getSortedRowModel();
  const shownIds = useMemo(() => shown.map(({ id }) => id), [shown]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: DRAG_DISTANCE },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  const list = useMemo(
    () => ({
      canReorder,
      cityId: city.id,
      dispatch,
      isSortedByQuantity,
      onNotice,
      setup,
    }),
    [canReorder, city.id, dispatch, isSortedByQuantity, onNotice, setup]
  );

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
    <div className="grid min-w-0 gap-1.5">
      <DataTableListToolbar
        hasOtherFilters={filter !== ""}
        mainFilters={BUILDING_MAIN_FILTERS}
        moreFilters={BUILDING_MORE_FILTERS}
        onReset={() => {
          setFilter("");
        }}
        search={
          <Input
            aria-label="Filter added buildings"
            className="h-7"
            onChange={(event) => {
              setFilter(event.target.value);
            }}
            placeholder="Filter added: is:pinned type:home level:<30"
            type="search"
            value={filter}
          />
        }
        sorts={BUILDING_SORTS}
        table={table}
      />
      {canReorder && query.errors.length === 0 ? null : (
        <QueryHint
          errors={query.errors}
          summary={`${shown.length} of ${setup.inv.length} shown · ${
            isFiltered ? "reset the filters" : "choose Your order"
          } to reorder`}
        />
      )}
      {shown.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-xs">
          No building matches these filters.
        </p>
      ) : (
        <BuildingListContext.Provider value={list}>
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
              items={shownIds}
              strategy={verticalListSortingStrategy}
            >
              <DataTableVirtual
                aria-label="Added buildings"
                estimateRowHeight={ROW_HEIGHT}
                headerClassName="bg-card"
                keepKey={draggedId}
                rowComponent={SortableBuildingRow}
                table={table}
              />
            </SortableContext>
          </DndContext>
        </BuildingListContext.Provider>
      )}
    </div>
  );
};
