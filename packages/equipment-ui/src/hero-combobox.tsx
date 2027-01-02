import {
  className as classLabel,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";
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
import type { VirtualOptionProps } from "@hoh-tools/ui/components/virtual-combobox";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useDeferredValue, useMemo, useState } from "react";
import type { Ref } from "react";

import { TYPED_REASONS } from "./controls.tsx";
import { heroSearchText } from "./filters.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import { matchesSearch } from "./team-model.ts";

const ICON_SIZE = 18;
/** About the height of an option, before it is measured. */
const OPTION_HEIGHT = 48;
const NO_IDS: ReadonlySet<string> = new Set();

const searchText = (hero: OwnedHero): string => heroSearchText(hero.id);

const isSameHero = (item: OwnedHero, value: OwnedHero): boolean =>
  item.id === value.id;

const heroIdOf = (hero: OwnedHero): string => hero.id;

const heroLabel = (hero: OwnedHero): string => heroName(hero.id);

const Badge = ({ children }: { children: string }) => (
  <span className="bg-muted shrink-0 px-1.5 font-mono tabular-nums">
    {children}
  </span>
);

/** One list entry: colour and class icons, name, class · colour, level and ascension. */
export const HeroOption = ({
  disabled,
  hero,
  note,
  optionProps,
  showLevels = true,
}: {
  disabled?: boolean;
  hero: OwnedHero;
  note?: string;
  optionProps: VirtualOptionProps;
  showLevels?: boolean;
}) => {
  const def = heroById(hero.id);
  const classId = def?.class ?? "";
  const color = def?.color ?? "";
  return (
    <ComboboxItem
      className="items-center"
      disabled={disabled}
      value={hero}
      {...optionProps}
    >
      <span className="flex shrink-0 items-center gap-0.5">
        <ElementIcon color={color} size={ICON_SIZE} />
        <ClassIcon classId={classId} size={ICON_SIZE} />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{heroName(hero.id)}</span>
        <span className="text-muted-foreground truncate">
          {classLabel(classId)} · {colorName(color)}
          {note === undefined ? "" : ` · ${note}`}
        </span>
      </span>
      {showLevels && (
        <>
          <Badge>{`Lv ${hero.level}`}</Badge>
          <Badge>{`Asc ${hero.ascension}`}</Badge>
        </>
      )}
    </ComboboxItem>
  );
};

/**
 * Searchable hero picker. Pass `inputValue` / `onInputValueChange` to own the typed text (the
 * advisor filters its table with it); otherwise the picker keeps it.
 */
export const HeroCombobox = ({
  className,
  disabledIds = NO_IDS,
  disabledNote,
  heroes,
  id,
  inputRef,
  inputValue,
  label,
  onChange,
  onInputValueChange,
  placeholder = "Search heroes",
  showLevels,
  value,
}: {
  className?: string;
  /** Heroes listed but not pickable, shown with `disabledNote`. */
  disabledIds?: ReadonlySet<string>;
  disabledNote?: string;
  heroes: readonly OwnedHero[];
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  inputValue?: string;
  label: string;
  onChange: (hero: OwnedHero | null) => void;
  onInputValueChange?: (text: string) => void;
  placeholder?: string;
  /** Off for lists of every hero, owned or not. */
  showLevels?: boolean;
  value: OwnedHero | null;
}) => {
  const [ownSearch, setOwnSearch] = useState("");
  const search = inputValue ?? ownSearch;
  const setSearch = onInputValueChange ?? setOwnSearch;
  const deferredSearch = useDeferredValue(search);
  const matches = useMemo(
    () =>
      heroes.filter((hero) => matchesSearch(searchText(hero), deferredSearch)),
    [deferredSearch, heroes]
  );

  return (
    <VirtualCombobox<OwnedHero>
      autoHighlight
      filter={null}
      inputValue={search}
      isItemEqualToValue={isSameHero}
      itemToStringLabel={heroLabel}
      items={matches}
      onInputValueChange={(text, details) => {
        if (TYPED_REASONS.has(details.reason)) {
          setSearch(text);
        }
      }}
      onValueChange={(next) => {
        setSearch("");
        onChange(next);
      }}
      value={value}
    >
      <ComboboxInput
        aria-label={label}
        className={cn("w-full", className)}
        id={id}
        placeholder={value === null ? placeholder : heroName(value.id)}
        ref={inputRef}
        showClear={search !== "" || value !== null}
      />
      <ComboboxContent className="min-w-80">
        <ComboboxEmpty>No hero matches.</ComboboxEmpty>
        <VirtualComboboxList
          estimateItemHeight={OPTION_HEIGHT}
          getKey={heroIdOf}
          renderItem={(hero: OwnedHero, optionProps) => {
            const disabled = disabledIds.has(hero.id);
            return (
              <HeroOption
                disabled={disabled}
                hero={hero}
                note={disabled ? disabledNote : undefined}
                optionProps={optionProps}
                showLevels={showLevels}
              />
            );
          }}
        />
      </ComboboxContent>
    </VirtualCombobox>
  );
};
