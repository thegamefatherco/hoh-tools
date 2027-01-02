import type { SquadStats } from "@hoh-tools/battle-log/replay-stats";
import { TYPED_REASONS } from "@hoh-tools/equipment-ui/controls";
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
import { useMemo, useState } from "react";

import { SIDE_LABELS } from "./squad-columns.tsx";
import { SquadName } from "./squad-name.tsx";

/** About the height of an option, before it is measured. */
const OPTION_HEIGHT = 32;

const squadKeyOf = ({ key }: SquadStats): string => key;
const squadNameOf = ({ name }: SquadStats): string => name;
const isSameSquad = (item: SquadStats, value: SquadStats): boolean =>
  item.key === value.key;

/** Picks a squad by name. The picked one shows as the placeholder, so that opening it lists all. */
export const SquadCombobox = ({
  onChange,
  squads,
  value,
}: {
  onChange: (squad: SquadStats) => void;
  squads: readonly SquadStats[];
  value: SquadStats;
}) => {
  const [search, setSearch] = useState("");
  /** Base UI reads grouped items from `items`. */
  const groups = useMemo(
    () =>
      (["own", "enemy"] as const)
        .map((side) => ({
          items: squads.filter((squad) => squad.side === side),
          value: SIDE_LABELS[side],
        }))
        .filter(({ items }) => items.length > 0),
    [squads]
  );
  return (
    <VirtualCombobox<SquadStats>
      autoHighlight
      inputValue={search}
      isItemEqualToValue={isSameSquad}
      itemToStringLabel={squadNameOf}
      items={groups}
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
        aria-label="Squad"
        className="w-full @xl:w-56"
        placeholder={value.name}
        showClear={search !== ""}
      />
      <ComboboxContent>
        <ComboboxEmpty>No squad matches.</ComboboxEmpty>
        <VirtualComboboxList
          estimateItemHeight={OPTION_HEIGHT}
          getKey={squadKeyOf}
          renderItem={(squad: SquadStats, optionProps) => (
            <ComboboxItem value={squad} {...optionProps}>
              <SquadName {...squad} />
            </ComboboxItem>
          )}
        />
      </ComboboxContent>
    </VirtualCombobox>
  );
};
