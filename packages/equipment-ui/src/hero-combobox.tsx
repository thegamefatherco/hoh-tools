import {
  className as classLabel,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useDeferredValue, useMemo, useState } from "react";

import { TYPED_REASONS } from "./controls.tsx";
import { heroSearchText } from "./filters.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import { matchesSearch } from "./team-model.ts";

const ICON_SIZE = 18;
const NO_IDS: ReadonlySet<string> = new Set();

const searchText = (hero: OwnedHero): string => heroSearchText(hero.id);

const isSameHero = (item: OwnedHero, value: OwnedHero): boolean =>
  item.id === value.id;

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
}: {
  disabled?: boolean;
  hero: OwnedHero;
  note?: string;
}) => {
  const def = heroById(hero.id);
  const classId = def?.class ?? "";
  const color = def?.color ?? "";
  return (
    <ComboboxItem className="items-center" disabled={disabled} value={hero}>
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
      <Badge>{`Lv ${hero.level}`}</Badge>
      <Badge>{`Asc ${hero.ascension}`}</Badge>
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
  inputValue,
  label,
  onChange,
  onInputValueChange,
  placeholder = "Search heroes",
  value,
}: {
  className?: string;
  /** Heroes listed but not pickable, shown with `disabledNote`. */
  disabledIds?: ReadonlySet<string>;
  disabledNote?: string;
  heroes: readonly OwnedHero[];
  id?: string;
  inputValue?: string;
  label: string;
  onChange: (hero: OwnedHero | null) => void;
  onInputValueChange?: (text: string) => void;
  placeholder?: string;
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
    <Combobox<OwnedHero>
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
        showClear={search !== "" || value !== null}
      />
      <ComboboxContent className="min-w-80">
        <ComboboxEmpty>No hero matches.</ComboboxEmpty>
        <ComboboxList>
          {(hero: OwnedHero) => {
            const disabled = disabledIds.has(hero.id);
            return (
              <HeroOption
                disabled={disabled}
                hero={hero}
                key={hero.id}
                note={disabled ? disabledNote : undefined}
              />
            );
          }}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
