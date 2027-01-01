import {
  GROUPS,
  SETS,
  setDescription,
  setName,
} from "@hoh-tools/equipment/data";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@hoh-tools/ui/components/combobox";
import { useMemo } from "react";

import { SetIcon } from "./icons.tsx";

interface SetOption {
  /** The set bonus, as the game describes it. */
  description: string;
  label: string;
  value: string;
}

interface SetGroup {
  items: SetOption[];
  value: string;
}

const CHIP_ICON_SIZE = 14;
const ITEM_ICON_SIZE = 28;

const OPTIONS: readonly SetOption[] = SETS.map((set) => ({
  description: setDescription(set.id),
  label: setName(set.id),
  value: set.id,
})).toSorted((left, right) => left.label.localeCompare(right.label));

const OPTION_BY_ID: ReadonlyMap<string, SetOption> = new Map(
  OPTIONS.map((option) => [option.value, option])
);

/** Sets by slot group, in the game's group order (Armament, Adornment). */
const GROUPED: readonly SetGroup[] = [...GROUPS.keys()].map((group) => ({
  items: OPTIONS.filter((option) => {
    const set = SETS.find((entry) => entry.id === option.value);
    return set?.group === group;
  }),
  value: group,
}));

/** Matches the set's name or its bonus, so "crit" finds the crit sets. */
const matchesQuery = (option: SetOption, query: string): boolean => {
  const needle = query.trim().toLocaleLowerCase();
  return (
    needle === "" ||
    option.label.toLocaleLowerCase().includes(needle) ||
    option.description.toLocaleLowerCase().includes(needle)
  );
};

const isSameSet = (left: SetOption, right: SetOption): boolean =>
  left.value === right.value;

/** Pick any number of sets, shown as chips; none means every set. */
export const SetPicker = ({
  group,
  label = "Sets",
  onChange,
  placeholder = "All sets",
  value,
}: {
  /** Offers only the sets of a slot group ("Armament"). */
  group?: string;
  label?: string;
  onChange: (sets: string[]) => void;
  /** Shown while no set is picked. */
  placeholder?: string;
  value: readonly string[];
}) => {
  const anchor = useComboboxAnchor();
  const selected = value.flatMap((id) => {
    const option = OPTION_BY_ID.get(id);
    return option === undefined ? [] : [option];
  });

  const groups = useMemo(
    () =>
      group === undefined
        ? GROUPED
        : GROUPED.filter((entry) => entry.value === group),
    [group]
  );

  return (
    <Combobox
      filter={matchesQuery}
      isItemEqualToValue={isSameSet}
      items={groups}
      multiple
      onValueChange={(next: SetOption[]) => {
        onChange(next.map((option) => option.value));
      }}
      value={selected}
    >
      <ComboboxChips className="w-full" ref={anchor}>
        <ComboboxValue>
          {(chosen: SetOption[]) => (
            <>
              {chosen.map((option) => (
                <ComboboxChip aria-label={option.label} key={option.value}>
                  <SetIcon set={option.value} size={CHIP_ICON_SIZE} />
                  {option.label}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput
                aria-label={label}
                placeholder={chosen.length > 0 ? "" : placeholder}
              />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor} className="min-w-72">
        <ComboboxEmpty>No set matches.</ComboboxEmpty>
        <ComboboxList>
          {(setGroup: SetGroup) => (
            <ComboboxGroup items={setGroup.items} key={setGroup.value}>
              <ComboboxLabel>{setGroup.value}</ComboboxLabel>
              <ComboboxCollection>
                {(option: SetOption) => (
                  <ComboboxItem
                    className="items-start"
                    key={option.value}
                    value={option}
                  >
                    <SetIcon set={option.value} size={ITEM_ICON_SIZE} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium">{option.label}</span>
                      {option.description !== "" && (
                        <span className="text-muted-foreground whitespace-normal">
                          {option.description}
                        </span>
                      )}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
