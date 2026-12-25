import {
  ageLabel,
  baseName,
  buildingsForCity,
  displayName,
  typeLabel,
} from "@hoh-tools/city-layout/data";
import type { RawBuilding, RawCity } from "@hoh-tools/city-layout/data";
import { matchesQuery, parseQuery } from "@hoh-tools/city-layout/query";
import type { InventoryRow } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import { Input } from "@hoh-tools/ui/components/input";
import { useDeferredValue, useId, useMemo, useState } from "react";

import { effectText, limitText } from "./describe";
import { Field } from "./panel-section";
import { QueryHint } from "./query-hint";

const MAX_LISTED = 300;
/** Input changes that come from typing, not from picking an item. */
const TYPED_REASONS = new Set(["input-change", "input-clear", "clear-press"]);

interface BuildingGroup {
  items: RawBuilding[];
  value: string;
}

const compareBuildings = (left: RawBuilding, right: RawBuilding): number =>
  left.t.localeCompare(right.t) ||
  baseName(left).localeCompare(baseName(right)) ||
  (right.lv ?? 0) - (left.lv ?? 0);

const numberFrom = (text: string): number => {
  const value = Number(text);
  return Number.isFinite(value) ? value : 0;
};

/** Matches grouped by type label, capped at MAX_LISTED buildings in total. */
const groupBuildings = (buildings: readonly RawBuilding[]): BuildingGroup[] => {
  const groups = new Map<string, RawBuilding[]>();
  for (const building of buildings.slice(0, MAX_LISTED)) {
    const label = typeLabel(building.t);
    const group = groups.get(label);
    if (group) {
      group.push(building);
    } else {
      groups.set(label, [building]);
    }
  }
  return [...groups].map(([value, items]) => ({ items, value }));
};

/** Size, with " water" for buildings that go on water. */
export const footprintText = (building: RawBuilding): string =>
  `${building.w}×${building.h}${building.wa ? " water" : ""}`;

const BuildingOption = ({
  building,
  count,
}: {
  building: RawBuilding;
  count: number;
}) => {
  const age = building.a ? ageLabel(building.a) : "";
  return (
    <ComboboxItem className="items-baseline" value={building}>
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{baseName(building)}</span>
        {age ? (
          <span className="text-muted-foreground truncate">{age}</span>
        ) : null}
      </span>
      {count > 0 ? (
        <span className="text-muted-foreground shrink-0">×{count} added</span>
      ) : null}
      {building.lv === null ? null : (
        <span className="bg-muted shrink-0 px-1.5 font-mono tabular-nums">
          Lv {building.lv}
        </span>
      )}
      <span className="text-muted-foreground w-16 shrink-0 text-right font-mono">
        {footprintText(building)}
      </span>
    </ComboboxItem>
  );
};

/** Grouped, filterable building picker with a quantity and an Add button. */
export const BuildingPicker = ({
  city,
  inventory,
  onAdd,
}: {
  city: RawCity;
  inventory: readonly InventoryRow[];
  onAdd: (id: string, quantity: number) => void;
}) => {
  const baseId = useId();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<RawBuilding | null>(null);
  const [quantityText, setQuantityText] = useState("1");
  const deferredSearch = useDeferredValue(search);

  const available = useMemo(() => buildingsForCity(city.id), [city.id]);
  const query = useMemo(() => parseQuery(deferredSearch), [deferredSearch]);
  const matches = useMemo(
    () =>
      available
        .filter((building) => matchesQuery(query, building))
        .toSorted(compareBuildings),
    [available, query]
  );
  const groups = useMemo(() => groupBuildings(matches), [matches]);
  const counts = useMemo(
    () => new Map(inventory.map((row) => [row.id, row.qty])),
    [inventory]
  );

  const chosen =
    selected && available.includes(selected) ? selected : undefined;

  return (
    <>
      <Field id={`${baseId}-search`} label="Add a building">
        <Combobox<RawBuilding>
          autoHighlight
          filter={null}
          inputValue={search}
          isItemEqualToValue={(item, value) => item.id === value.id}
          itemToStringLabel={displayName}
          items={groups}
          onInputValueChange={(value, details) => {
            if (TYPED_REASONS.has(details.reason)) {
              setSearch(value);
            }
          }}
          onValueChange={(value) => {
            setSelected(value);
          }}
          value={chosen ?? null}
        >
          <ComboboxInput
            className="w-full"
            id={`${baseId}-search`}
            placeholder="Search or filter: type:farm level:>=12 era:byz"
            showClear={search !== ""}
          />
          <ComboboxContent>
            <ComboboxEmpty>No buildings match.</ComboboxEmpty>
            <ComboboxList>
              {(group: BuildingGroup) => (
                <ComboboxGroup items={group.items} key={group.value}>
                  <ComboboxLabel className="bg-popover sticky top-0 z-10 font-medium">
                    {group.value}
                  </ComboboxLabel>
                  <ComboboxCollection>
                    {(building: RawBuilding) => (
                      <BuildingOption
                        building={building}
                        count={counts.get(building.id) ?? 0}
                        key={building.id}
                      />
                    )}
                  </ComboboxCollection>
                </ComboboxGroup>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </Field>
      <QueryHint
        errors={query.errors}
        summary={
          matches.length > MAX_LISTED
            ? `Showing ${MAX_LISTED} of ${matches.length} matches: refine the query`
            : `${matches.length} matches`
        }
      />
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
            if (chosen) {
              onAdd(chosen.id, numberFrom(quantityText) || 1);
            }
          }}
        >
          Add
        </Button>
      </div>
    </>
  );
};
