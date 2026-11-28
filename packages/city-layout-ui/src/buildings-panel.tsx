import {
  ageLabel,
  ageOrder,
  baseName,
  buildingById,
  buildingsForCity,
  cultureOf,
  displayName,
  hasCulture,
  limitOf,
  typeLabel,
} from "@hoh-tools/city-layout/data";
import type { RawBuilding, RawCity } from "@hoh-tools/city-layout/data";
import type { EngineInput } from "@hoh-tools/city-layout/input";
import { spaceSummary } from "@hoh-tools/city-layout/input";
import { addToInventory, limitViolations } from "@hoh-tools/city-layout/setup";
import type { CitySetup, InventoryRow } from "@hoh-tools/city-layout/setup";
import { Alert, AlertDescription } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { Input } from "@hoh-tools/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hoh-tools/ui/components/select";
import { cn } from "@hoh-tools/ui/lib/utils";
import { TriangleAlert, X } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState } from "react";
import type { Dispatch } from "react";

import { effectText, limitText } from "./describe";
import { Field, PanelSection } from "./panel-section";
import {
  removeRow,
  setCultureOverride,
  setInventory,
  setQuantity,
} from "./state";
import type { Action } from "./state";
import { nameOf } from "./use-city-layout";

const ALL = "";
const MAX_LISTED = 300;
const TIGHT_SHARE = 0.93;

const compareBuildings = (left: RawBuilding, right: RawBuilding): number =>
  left.t.localeCompare(right.t) ||
  baseName(left).localeCompare(baseName(right)) ||
  (right.lv ?? 0) - (left.lv ?? 0);

const numberFrom = (text: string): number => {
  const value = Number(text);
  return Number.isFinite(value) ? value : 0;
};

const FilterSelect = ({
  id,
  label,
  onChange,
  options,
  value,
}: {
  id: string;
  label: string;
  onChange: (value: string) => void;
  options: { label: string; value: string }[];
  value: string;
}) => (
  <Field id={id} label={label}>
    <Select
      onValueChange={(next) => {
        onChange(next ?? ALL);
      }}
      value={value}
    >
      <SelectTrigger className="w-full" id={id}>
        <SelectValue>
          {(current: string) =>
            options.find((option) => option.value === current)?.label
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </Field>
);

const InventoryEntry = ({
  dispatch,
  row,
  index,
}: {
  dispatch: Dispatch<Action>;
  index: number;
  row: InventoryRow;
}) => {
  const building = buildingById(row.id);
  if (!building) {
    return null;
  }
  const limit = limitOf(building);
  const culture = row.cul ?? cultureOf(building) ?? [0, 0];
  const pinned = (row.locks ?? []).filter(Boolean).length;
  const name = displayName(building);
  return (
    <li className="border-border grid grid-cols-[1fr_auto_auto] items-start gap-2 border-b py-2 last:border-b-0">
      <div className="grid min-w-0 gap-1">
        <span className="text-xs">
          {name}{" "}
          <span className="text-muted-foreground font-mono">
            {building.w}×{building.h}
            {building.wa ? " water" : ""}
          </span>
          {pinned > 0 ? (
            <span className="text-muted-foreground"> · {pinned} pinned</span>
          ) : null}
        </span>
        {hasCulture(building) ? (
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

const SpaceSummary = ({
  input,
  setup,
}: {
  input: EngineInput;
  setup: CitySetup;
}) => {
  const space = spaceSummary(input);
  const violations = limitViolations(setup.inv);
  const doesNotFit =
    space.needLand > space.land || space.needWater > space.water;
  const isTight = !doesNotFit && space.needLand > TIGHT_SHARE * space.land;
  const isError = doesNotFit || violations.length > 0;
  return (
    <Alert variant={isError ? "destructive" : "default"}>
      {isError || isTight ? (
        <TriangleAlert
          className={isTight && !isError ? "text-fb-orange" : ""}
        />
      ) : null}
      <AlertDescription className={isError ? "" : "text-foreground"}>
        <p>
          Land: <strong>{space.needLand}</strong> tiles needed /{" "}
          <strong>{space.land}</strong> free
          {space.water > 0 || space.needWater > 0 ? (
            <>
              {" "}
              · Water: <strong>{space.needWater}</strong> /{" "}
              <strong>{space.water}</strong>
            </>
          ) : null}
        </p>
        {doesNotFit ? (
          <p>
            Doesn't fit: unlock more expansions or remove buildings, otherwise
            some will be left out.
          </p>
        ) : null}
        {isTight ? (
          <p>Very tight: packing may fail even though the tile count works.</p>
        ) : null}
        {violations.length > 0 ? (
          <p>Over the limit: {violations.join(", ")} (max 1 per city).</p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
};

/** Building picker, inventory and space summary. */
export const BuildingsPanel = ({
  city,
  dispatch,
  input,
  onNotice,
  setup,
}: {
  city: RawCity;
  dispatch: Dispatch<Action>;
  input: EngineInput;
  onNotice: (message: string) => void;
  setup: CitySetup;
}) => {
  const baseId = useId();
  const [type, setType] = useState(ALL);
  const [age, setAge] = useState(ALL);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [quantityText, setQuantityText] = useState("1");
  const deferredSearch = useDeferredValue(search);

  const available = useMemo(() => buildingsForCity(city.id), [city.id]);
  const typeOptions = useMemo(() => {
    const types = [
      ...new Set(available.map((building) => building.t)),
    ].toSorted();
    return [
      { label: "All types", value: ALL },
      ...types.map((value) => ({ label: typeLabel(value), value })),
    ];
  }, [available]);
  const ageOptions = useMemo(() => {
    const ages = [
      ...new Set(available.map((building) => building.a).filter(Boolean)),
    ].toSorted((left, right) => ageOrder(right) - ageOrder(left));
    return [
      { label: "All ages", value: ALL },
      ...ages.map((value) => ({ label: ageLabel(value), value })),
    ];
  }, [available]);

  const matches = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return available
      .filter(
        (building) =>
          (type === ALL || building.t === type) &&
          (age === ALL || building.a === age) &&
          (query === "" ||
            displayName(building).toLowerCase().includes(query) ||
            building.id.toLowerCase().includes(query))
      )
      .toSorted(compareBuildings);
  }, [available, type, age, deferredSearch]);

  const chosen = selected ? buildingById(selected) : undefined;

  const add = (id: string): void => {
    const outcome = addToInventory(
      setup.inv,
      id,
      numberFrom(quantityText) || 1,
      nameOf
    );
    dispatch({ type: "update-city", update: setInventory(outcome.inventory) });
    if (outcome.notice) {
      onNotice(outcome.notice);
    }
  };

  return (
    <PanelSection meta={`${input.items.length} buildings`} title="Buildings">
      <div className="grid grid-cols-2 gap-2">
        <FilterSelect
          id={`${baseId}-type`}
          label="Type"
          onChange={setType}
          options={typeOptions}
          value={type}
        />
        <FilterSelect
          id={`${baseId}-age`}
          label="Age"
          onChange={setAge}
          options={ageOptions}
          value={age}
        />
      </div>
      <Field id={`${baseId}-search`} label="Search">
        <Input
          id={`${baseId}-search`}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          placeholder="e.g. premium, farm, lv 42"
          type="search"
          value={search}
        />
      </Field>
      <div
        aria-label="Buildings you can add"
        className="border-border h-48 overflow-y-auto border"
        role="listbox"
      >
        {matches.slice(0, MAX_LISTED).map((building) => (
          <button
            aria-selected={building.id === selected}
            className={cn(
              "hover:bg-muted focus-visible:ring-ring/50 flex w-full items-baseline justify-between gap-2 px-2 py-1 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset",
              building.id === selected && "bg-muted font-medium"
            )}
            key={building.id}
            onClick={() => {
              setSelected(building.id);
            }}
            onDoubleClick={() => {
              add(building.id);
            }}
            role="option"
            type="button"
          >
            <span className="min-w-0 truncate">{displayName(building)}</span>
            <span className="text-muted-foreground shrink-0 font-mono">
              {building.w}×{building.h}
            </span>
          </button>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">
        {matches.length > MAX_LISTED
          ? `Showing ${MAX_LISTED} of ${matches.length} matches: refine the filters`
          : `${matches.length} matches`}{" "}
        · double-click to add
      </p>
      {chosen ? (
        <div className="grid gap-1 text-xs">
          <span className="font-medium">{displayName(chosen)}</span>
          <span className="text-muted-foreground">
            {chosen.w}×{chosen.h} · {effectText(chosen)}
          </span>
          {limitText(chosen) ? (
            <span className="text-muted-foreground">{limitText(chosen)}</span>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-end gap-2">
        <Field id={`${baseId}-qty`} label="Quantity">
          <Input
            className="w-20"
            id={`${baseId}-qty`}
            inputMode="numeric"
            min={1}
            onChange={(event) => {
              setQuantityText(event.target.value);
            }}
            type="number"
            value={quantityText}
          />
        </Field>
        <Button
          disabled={!chosen}
          onClick={() => {
            if (selected) {
              add(selected);
            }
          }}
        >
          Add
        </Button>
      </div>

      {setup.inv.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          No buildings yet. Pick from the list above.
        </p>
      ) : (
        <ul className="grid">
          {setup.inv.map((row, index) => (
            <InventoryEntry
              dispatch={dispatch}
              index={index}
              key={row.id}
              row={row}
            />
          ))}
        </ul>
      )}
      <SpaceSummary input={input} setup={setup} />
      <p className="text-muted-foreground text-xs/relaxed">
        List everything that sits in the city: city hall, barracks and specials
        take space even without a culture effect. Culture values are editable
        per row (needed for evolving buildings).
      </p>
    </PanelSection>
  );
};
