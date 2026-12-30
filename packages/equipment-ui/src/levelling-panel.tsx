import type { OwnedHero } from "@hoh-tools/equipment/model";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import { useMemo, useState } from "react";

import { filterLevelling, NO_LEVELLING_FILTERS } from "./filters.ts";
import type { LevellingFilters } from "./filters.ts";
import { formatFit } from "./format.ts";
import { HeroCombobox } from "./hero-combobox.tsx";
import { PLAN_LABELS, plannedHeroName } from "./hero-plans.ts";
import {
  BasicFilters,
  Field,
  FilterLayout,
  ItemResults,
  ItemsHeader,
  OWNERSHIP_OPTIONS,
  SelectFilter,
} from "./item-filters.tsx";
import type { SelectOption } from "./item-filters.tsx";
import {
  LEVELLING_SORTERS,
  levellingHeroIds,
  levellingItems,
} from "./levelling-model.ts";
import type { LevellingSort } from "./levelling-model.ts";
import { LockButton } from "./lock-button.tsx";
import { pickableHeroes } from "./team-model.ts";
import type { LockToggles } from "./use-lock-toggles.ts";

const PLAN_OPTIONS: readonly SelectOption<LevellingFilters["plan"]>[] = [
  { label: "In use or later", value: "all" },
  { label: PLAN_LABELS.inUse, value: "inUse" },
  { label: PLAN_LABELS.later, value: "later" },
];
const SORT_OPTIONS: readonly SelectOption<LevellingSort>[] = [
  { label: "Biggest gain first", value: "gain" },
  { label: "Fewest levels to max", value: "levels" },
  { label: "Best fit at max", value: "fit" },
  { label: "Highest rarity", value: "rarity" },
];

const LevellingFooter = ({ review }: { review: ItemReview }) =>
  review.worthLevelling.map(({ currentFit, heroId, plan, potentialFit }) => (
    <span className="min-w-0 basis-full truncate" key={heroId}>
      {plannedHeroName(heroId, plan)}: {formatFit(currentFit)} now →{" "}
      {formatFit(potentialFit)} at max
    </span>
  ));

/** Items that would beat what a hero wears now, once levelled to max. */
export const LevellingPanel = ({
  heroes,
  locks,
  review,
}: {
  heroes: readonly OwnedHero[];
  locks: LockToggles | null;
  review: InventoryReview;
}) => {
  const [filters, setFilters] =
    useState<LevellingFilters>(NO_LEVELLING_FILTERS);
  const [sort, setSort] = useState<LevellingSort>("gain");

  const items = useMemo(() => levellingItems(review), [review]);
  const pickable = useMemo(() => {
    const ids = levellingHeroIds(items);
    return pickableHeroes(heroes).filter((hero) => ids.has(hero.id));
  }, [heroes, items]);
  const visible = useMemo(
    () => filterLevelling(items, filters).toSorted(LEVELLING_SORTERS[sort]),
    [filters, items, sort]
  );

  const update = (patch: Partial<LevellingFilters>): void => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };

  return (
    <FilterLayout
      filters={
        <BasicFilters
          extra={
            <Field label="Hero">
              <HeroCombobox
                heroes={pickable}
                label="Hero to level for"
                onChange={(hero) => {
                  update({ heroId: hero?.id ?? null });
                }}
                placeholder="All heroes"
                value={
                  heroes.find((hero) => hero.id === filters.heroId) ?? null
                }
              />
            </Field>
          }
          filters={filters}
          onChange={update}
        >
          <SelectFilter
            label="Heroes in use or for later"
            onChange={(plan) => {
              update({ plan });
            }}
            options={PLAN_OPTIONS}
            value={filters.plan}
          />
          <SelectFilter
            label="Worn or free"
            onChange={(ownership) => {
              update({ ownership });
            }}
            options={OWNERSHIP_OPTIONS}
            value={filters.ownership}
          />
          <SelectFilter
            label="Sort"
            onChange={setSort}
            options={SORT_OPTIONS}
            value={sort}
          />
        </BasicFilters>
      }
      label="Worth levelling"
    >
      <ItemsHeader
        description="Levelled to max, these would beat what a hero wears now. Heroes in use come first; Later marks strong heroes without gear yet."
        title="Worth levelling"
      />
      <ItemResults
        emptyText="Nothing to level: your heroes already wear their best pieces."
        footer={(item) => <LevellingFooter review={item} />}
        headerAction={
          locks === null
            ? undefined
            : ({ item }) => <LockButton item={item} locks={locks} />
        }
        mode="potential"
        reviews={visible}
        total={items.length}
      />
    </FilterLayout>
  );
};
