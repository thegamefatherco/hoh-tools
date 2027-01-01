import {
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
} from "@hoh-tools/ui/components/combobox";
import {
  VirtualCombobox,
  VirtualComboboxList,
} from "@hoh-tools/ui/components/virtual-combobox";
import type { ReactNode } from "react";
import { useDeferredValue, useMemo, useState } from "react";

import { TYPED_REASONS } from "./controls.tsx";
import { matchesSearch } from "./team-model.ts";

/** About the height of an option, before it is measured. */
const OPTION_HEIGHT = 48;

export interface AddOption {
  /** Shown under the name. */
  detail: string;
  icon: ReactNode;
  key: string;
  label: string;
  /** What the search looks in. */
  searchText: string;
}

export interface AddGroup<Option extends AddOption> {
  items: Option[];
  /** The group's heading. */
  value: string;
}

const keyOf = (option: AddOption): string => option.key;

const isSameOption = (left: AddOption, right: AddOption): boolean =>
  left.key === right.key;

const labelOf = (option: AddOption): string => option.label;

/** A search that adds what is picked to a list, then clears itself for the next one. */
export const SearchAdd = <Option extends AddOption>({
  addedKeys,
  disabled = false,
  emptyText,
  groups,
  label,
  onAdd,
  placeholder,
}: {
  /** Options already in the list: shown, but not pickable again. */
  addedKeys: ReadonlySet<string>;
  disabled?: boolean;
  emptyText: string;
  groups: readonly AddGroup<Option>[];
  label: string;
  onAdd: (option: Option) => void;
  placeholder: string;
}) => {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const matches = useMemo(
    () =>
      groups
        .map(({ items, value }) => ({
          items: items.filter((option) =>
            matchesSearch(option.searchText, deferredSearch)
          ),
          value,
        }))
        .filter(({ items }) => items.length > 0),
    [deferredSearch, groups]
  );

  return (
    <VirtualCombobox<Option>
      autoHighlight
      disabled={disabled}
      filter={null}
      inputValue={search}
      isItemEqualToValue={isSameOption}
      itemToStringLabel={labelOf}
      items={matches}
      onInputValueChange={(text, details) => {
        if (TYPED_REASONS.has(details.reason)) {
          setSearch(text);
        }
      }}
      onValueChange={(option) => {
        setSearch("");
        if (option !== null) {
          onAdd(option);
        }
      }}
      value={null}
    >
      <ComboboxInput
        aria-label={label}
        className="w-full"
        disabled={disabled}
        placeholder={placeholder}
        showClear={search !== ""}
      />
      <ComboboxContent className="min-w-80">
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <VirtualComboboxList
          estimateItemHeight={OPTION_HEIGHT}
          getKey={keyOf}
          renderItem={(option: Option, optionProps) => {
            const isAdded = addedKeys.has(option.key);
            return (
              <ComboboxItem
                className="items-center"
                disabled={isAdded}
                value={option}
                {...optionProps}
              >
                <span className="flex shrink-0 items-center gap-0.5 empty:hidden">
                  {option.icon}
                </span>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate font-medium">{option.label}</span>
                  <span className="text-muted-foreground truncate">
                    {option.detail}
                    {isAdded ? " · Added" : ""}
                  </span>
                </span>
              </ComboboxItem>
            );
          }}
        />
      </ComboboxContent>
    </VirtualCombobox>
  );
};
