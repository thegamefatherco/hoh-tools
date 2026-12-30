/** The parts of a row in the list of added buildings. */
import { useSortable } from "@dnd-kit/sortable";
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
import type { RawBuilding } from "@hoh-tools/city-layout/data";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import { DataTableCells } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import type { DataTableRowProps } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { Input } from "@hoh-tools/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hoh-tools/ui/components/select";
import { TableRow } from "@hoh-tools/ui/components/table";
import { cn } from "@hoh-tools/ui/lib/utils";
import { GripVertical, Lock, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { Dispatch } from "react";

import { footprintText } from "./building-picker";
import type { BuildingRow } from "./building-rows";
import { effectText } from "./describe";
import {
  changeLevel,
  removeRow,
  setCultureOverride,
  setQuantity,
  unpinRow,
} from "./state";
import type { Action } from "./state";

/** What the cells need besides the row; in a context, so that the columns stay the same objects. */
export interface BuildingListContextValue {
  canReorder: boolean;
  cityId: string;
  dispatch: Dispatch<Action>;
  /** Sorted by quantity, a row would move away while its quantity is typed. */
  isSortedByQuantity: boolean;
  onNotice: (message: string) => void;
  setup: CitySetup;
}

export const BuildingListContext =
  createContext<BuildingListContextValue | null>(null);

const useBuildingList = (): BuildingListContextValue => {
  const list = useContext(BuildingListContext);
  if (list === null) {
    throw new Error("Building cells must be inside a BuildingListContext");
  }
  return list;
};

type DragHandleProps = Pick<
  ReturnType<typeof useSortable>,
  "attributes" | "listeners" | "setActivatorNodeRef"
>;

const DragHandleContext = createContext<DragHandleProps | null>(null);

const REORDER_HINT = "Reset the filters and choose Your order to reorder";

const numberFrom = (text: string): number => {
  const value = Number(text);
  return Number.isFinite(value) ? value : 0;
};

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

/** A table row that can be dragged by its handle. */
export const SortableBuildingRow = ({
  className,
  ref: measureRef,
  row,
  ...props
}: DataTableRowProps<BuildingRow>) => {
  const { canReorder } = useBuildingList();
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ disabled: !canReorder, id: row.id });
  const attach = useCallback(
    (element: HTMLTableRowElement | null) => {
      setNodeRef(element);
      if (typeof measureRef === "function") {
        measureRef(element);
      }
    },
    [measureRef, setNodeRef]
  );
  const handle = useMemo(
    () => ({ attributes, listeners, setActivatorNodeRef }),
    [attributes, listeners, setActivatorNodeRef]
  );
  return (
    <DragHandleContext.Provider value={handle}>
      <TableRow
        {...props}
        className={cn(
          className,
          isDragging && "bg-card relative z-5 opacity-80 shadow-md"
        )}
        ref={attach}
        style={{ transform: CSS.Translate.toString(transform), transition }}
      >
        <DataTableCells row={row} />
      </TableRow>
    </DragHandleContext.Provider>
  );
};

export const HandleCell = ({ building }: BuildingRow) => {
  const { canReorder } = useBuildingList();
  const handle = useContext(DragHandleContext);
  const name = displayName(building);
  return (
    <button
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mt-0.5 block cursor-grab touch-none outline-none focus-visible:ring-2 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
      disabled={!canReorder}
      ref={handle?.setActivatorNodeRef}
      title={canReorder ? undefined : REORDER_HINT}
      type="button"
      {...handle?.attributes}
      {...handle?.listeners}
      aria-label={
        canReorder ? `Reorder ${name}` : `Reorder ${name} (${REORDER_HINT})`
      }
    >
      <GripVertical className="size-4" />
    </button>
  );
};

/** What the building is and does, with its level, culture and pins to change. */
export const BuildingCell = ({ building, index, pinned, row }: BuildingRow) => {
  const { cityId, dispatch, onNotice, setup } = useBuildingList();
  const limit = limitOf(building);
  const name = displayName(building);
  const age = building.a ? ageLabel(building.a) : "";
  return (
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
        <CultureInputs
          culture={row.cul ?? cultureOf(building) ?? [0, 0]}
          dispatch={dispatch}
          index={index}
        />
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
  );
};

export const QuantityCell = ({ building, index, row }: BuildingRow) => {
  const { dispatch, isSortedByQuantity } = useBuildingList();
  const [draft, setDraft] = useState<string | null>(null);
  const save = (text: string): void => {
    dispatch({
      type: "update-city",
      update: setQuantity(index, numberFrom(text)),
    });
  };
  const saveDraft = (): void => {
    if (draft !== null) {
      save(draft);
      setDraft(null);
    }
  };
  return (
    <Input
      aria-label={`Quantity of ${displayName(building)}`}
      className="h-7 w-full"
      inputMode="numeric"
      max={limitOf(building)?.max}
      min={0}
      onBlur={saveDraft}
      onChange={(event) => {
        if (isSortedByQuantity) {
          setDraft(event.target.value);
        } else {
          save(event.target.value);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          saveDraft();
        }
      }}
      type="number"
      value={draft ?? row.qty}
    />
  );
};

export const RemoveCell = ({ building, index }: BuildingRow) => {
  const { dispatch } = useBuildingList();
  return (
    <Button
      aria-label={`Remove ${displayName(building)}`}
      onClick={() => {
        dispatch({ type: "update-city", update: removeRow(index) });
      }}
      size="icon-sm"
      variant="ghost"
    >
      <X />
    </Button>
  );
};
