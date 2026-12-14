import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

/** Input changes that come from typing, not from picking an item. */
export const TYPED_REASONS: ReadonlySet<string> = new Set([
  "input-change",
  "input-clear",
  "clear-press",
]);

const WORDS = /[\s·]+/u;

const wordsOf = (text: string): string[] =>
  text
    .toLocaleLowerCase()
    .split(WORDS)
    .filter((word) => word !== "");

/**
 * Every word of the query starts a word of the text, case-insensitively: "3" finds "Stage 3"
 * and "3-2" but not "Encounter 13".
 */
export const matchesWords = (text: string, query: string): boolean => {
  const words = wordsOf(text);
  return wordsOf(query).every((needle) =>
    words.some((word) => word.startsWith(needle))
  );
};

/**
 * A searchable single-pick list. The input holds only what the user types; the picked entry
 * shows as the placeholder, so opening it lists everything instead of just the current pick.
 */
export const SearchCombobox = <T,>({
  className,
  contentClassName,
  empty,
  id,
  items,
  label,
  onChange,
  renderItem,
  searchText,
  value,
}: {
  className?: string;
  contentClassName?: string;
  empty: string;
  id: string;
  items: readonly T[];
  label: (item: T) => string;
  onChange: (item: T) => void;
  renderItem: (item: T) => ReactNode;
  searchText: (item: T) => string;
  value: T | null;
}) => {
  const [search, setSearch] = useState("");
  const matches = useMemo(
    () => items.filter((item) => matchesWords(searchText(item), search)),
    [items, search, searchText]
  );

  return (
    <Combobox<T>
      autoHighlight
      filter={null}
      inputValue={search}
      itemToStringLabel={label}
      items={matches}
      onInputValueChange={(text, details) => {
        if (TYPED_REASONS.has(details.reason)) {
          setSearch(text);
        }
      }}
      onValueChange={(next) => {
        setSearch("");
        if (next !== null) {
          onChange(next);
        }
      }}
      value={value}
    >
      <ComboboxInput
        className={className}
        id={id}
        placeholder={value === null ? "Search" : label(value)}
        showClear={search !== ""}
      />
      <ComboboxContent className={contentClassName}>
        <ComboboxEmpty>{empty}</ComboboxEmpty>
        <ComboboxList>{renderItem}</ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
