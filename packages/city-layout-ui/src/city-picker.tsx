import {
  buildingsForCity,
  CITY_IDS,
  cityById,
} from "@hoh-tools/city-layout/data";
import { cityLabel } from "@hoh-tools/city-layout/label";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import { useMemo, useState } from "react";

/** Input changes that come from typing, not from picking an item. */
const TYPED_REASONS = new Set(["input-change", "input-clear", "clear-press"]);

interface CityOption {
  areas: number;
  buildings: number;
  expansions: number;
  id: string;
  label: string;
  /** Tiles per expansion side. */
  size: number;
  starting: number;
}

const OPTIONS: readonly CityOption[] = CITY_IDS.map((id) => {
  const city = cityById(id);
  return {
    areas: city?.areas.length ?? 0,
    buildings: buildingsForCity(id).length,
    expansions: city?.exp.length ?? 0,
    id,
    label: cityLabel(id),
    size: city?.size ?? 0,
    starting: city?.init.length ?? 0,
  };
});

const OPTION_BY_ID: ReadonlyMap<string, CityOption> = new Map(
  OPTIONS.map((option) => [option.id, option])
);

const optionLabel = (option: CityOption): string => option.label;

const isSameCity = (item: CityOption, value: CityOption): boolean =>
  item.id === value.id;

/** Every word must appear in the city's label or id. */
const matches = (option: CityOption, query: string): boolean => {
  const haystack = `${option.label} ${option.id}`.toLocaleLowerCase();
  return query
    .toLocaleLowerCase()
    .split(" ")
    .every((word) => haystack.includes(word));
};

const detailText = (option: CityOption): string => {
  const parts = [
    `${option.starting} starting / ${option.expansions} expansions`,
    `${option.size}×${option.size} tiles`,
  ];
  if (option.areas > 0) {
    parts.push(`${option.areas} culture areas`);
  }
  return parts.join(" · ");
};

const CityItem = ({ option }: { option: CityOption }) => (
  <ComboboxItem className="items-center" value={option}>
    <span className="grid min-w-0 flex-1">
      <span className="truncate font-medium">{option.label}</span>
      <span className="text-muted-foreground truncate tabular-nums">
        {detailText(option)}
      </span>
    </span>
    <span className="bg-muted shrink-0 px-1.5 font-mono tabular-nums">
      {option.buildings} buildings
    </span>
  </ComboboxItem>
);

/** Searchable city selector; each city shows its expansions, culture areas and buildings. */
export const CityPicker = ({
  id,
  onChange,
  value,
}: {
  id: string;
  onChange: (cityId: string) => void;
  value: string;
}) => {
  const [search, setSearch] = useState("");
  const selected = OPTION_BY_ID.get(value) ?? null;
  const items = useMemo(
    () => OPTIONS.filter((option) => matches(option, search.trim())),
    [search]
  );

  return (
    <Combobox<CityOption>
      autoHighlight
      filter={null}
      inputValue={search}
      isItemEqualToValue={isSameCity}
      itemToStringLabel={optionLabel}
      items={items}
      onInputValueChange={(text, details) => {
        if (TYPED_REASONS.has(details.reason)) {
          setSearch(text);
        }
      }}
      onValueChange={(next) => {
        setSearch("");
        if (next !== null && next.id !== value) {
          onChange(next.id);
        }
      }}
      value={selected}
    >
      <ComboboxInput
        className="min-w-56"
        id={id}
        placeholder={selected?.label ?? "Search cities"}
        showClear={search !== ""}
      />
      <ComboboxContent className="min-w-[28rem]">
        <ComboboxEmpty>No city matches.</ComboboxEmpty>
        <ComboboxList>
          {(option: CityOption) => <CityItem key={option.id} option={option} />}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
