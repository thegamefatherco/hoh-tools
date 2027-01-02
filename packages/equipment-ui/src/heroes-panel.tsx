import type { Build } from "@hoh-tools/equipment/builds";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { HeroPlan, PlanOverrides } from "@hoh-tools/equipment/relevance";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { DataTableListToolbar } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableVirtual } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { NoMatches } from "@hoh-tools/ui/components/no-matches";
import { useDataTable } from "@hoh-tools/ui/hooks/use-data-table";
import {
  facetCounts,
  withPresentOptions,
} from "@hoh-tools/ui/lib/facet-counts";
import { useMemo } from "react";

import type { Equipping } from "./equip-controls.tsx";
import {
  HERO_COLUMNS,
  HERO_MAIN_FILTERS,
  HERO_MORE_FILTERS,
  HERO_SORTS,
  HeroTableRow,
  SelectHeroContext,
} from "./hero-columns.tsx";
import { HeroCombobox } from "./hero-combobox.tsx";
import { HeroDetail } from "./hero-detail.tsx";
import { HERO_VALUES, heroRows } from "./hero-rows.ts";
import type { HeroRow } from "./hero-rows.ts";
import { useColumnChoices } from "./use-column-choices.ts";

/** About the height of a table row, before it is measured. */
const ROW_HEIGHT = 35;
/** Pinned when the table scrolls sideways. */
const INITIAL_STATE = {
  columnPinning: { end: [], start: ["icon", "hero"] },
};

const heroIdOf = ({ hero }: HeroRow): string => hero.id;

/** Unlocked heroes, most to gain first; selecting one shows its gear and best builds. */
export const HeroesPanel = ({
  builds,
  equipping,
  heroes,
  items,
  mode,
  onPlansChange,
  onSelect,
  overrides,
  plans,
  selectedId,
  server,
}: {
  builds: Readonly<Record<string, Build[]>>;
  equipping: Equipping | null;
  heroes: readonly OwnedHero[];
  items: readonly OwnedItem[];
  mode: StatMode;
  onPlansChange: (change: (plans: PlanOverrides) => PlanOverrides) => void;
  onSelect: (heroId: string | null) => void;
  /** The player's own plans for heroes. */
  overrides: PlanOverrides;
  /** Every hero's plan, the player's own included. */
  plans: Readonly<Record<string, HeroPlan>>;
  selectedId: string | null;
  server: string | null;
}) => {
  const rows = useMemo(
    () => heroRows({ builds, heroes, items, mode, plans }),
    [builds, heroes, items, mode, plans]
  );
  const facets = useMemo(() => facetCounts(rows, HERO_VALUES), [rows]);
  const columns = useMemo(
    () => withPresentOptions(HERO_COLUMNS, facets),
    [facets]
  );
  const { isWidened, ref, tableOptions } = useColumnChoices(
    "heroes",
    HERO_COLUMNS
  );
  const { table } = useDataTable({
    columns,
    data: rows,
    facets,
    getRowId: heroIdOf,
    initialState: INITIAL_STATE,
    ...tableOptions,
  });
  const search = table.getColumn("hero");
  const query = search?.getFilterValue();
  // Heroes the other filters let through, in table order.
  const pickable = search
    ?.getFacetedRowModel()
    .rows.map(({ original }) => original.hero);
  const visibleCount = table.getFilteredRowModel().rows.length;

  const selected = heroes.find((hero) => hero.id === selectedId);
  if (selected !== undefined) {
    return (
      <HeroDetail
        equipping={equipping}
        hero={selected}
        items={items}
        mode={mode}
        onBack={() => {
          onSelect(null);
        }}
        onPlansChange={onPlansChange}
        overrides={overrides}
        server={server}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2" ref={ref}>
      <DataTableListToolbar
        mainFilters={HERO_MAIN_FILTERS}
        moreFilters={HERO_MORE_FILTERS}
        search={
          <HeroCombobox
            className="w-full @xl:w-80"
            heroes={pickable ?? []}
            inputValue={typeof query === "string" ? query : ""}
            label="Search heroes"
            onChange={(hero) => {
              if (hero !== null) {
                onSelect(hero.id);
              }
            }}
            onInputValueChange={(text) => {
              search?.setFilterValue(text || undefined);
            }}
            placeholder="Search heroes: name, class or colour"
            value={null}
          />
        }
        sorts={HERO_SORTS}
        table={table}
      />
      <p className="text-muted-foreground" role="status">
        {visibleCount} of {rows.length} heroes
      </p>
      {visibleCount === 0 ? (
        <NoMatches
          onReset={() => {
            table.resetColumnFilters(true);
          }}
        >
          No hero matches these filters.
        </NoMatches>
      ) : (
        <SelectHeroContext.Provider value={onSelect}>
          <DataTableVirtual
            aria-label="Heroes"
            estimateRowHeight={ROW_HEIGHT}
            isWidened={isWidened}
            rowComponent={HeroTableRow}
            table={table}
          />
        </SelectHeroContext.Provider>
      )}
    </div>
  );
};
