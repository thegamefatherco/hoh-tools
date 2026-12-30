import { heroName } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import { useMemo, useState } from "react";

import { matchesLevelling, NO_LEVELLING_FILTERS } from "./filters.ts";
import type { LevellingFilters } from "./filters.ts";
import { formatFit } from "./format.ts";
import { HeroCombobox } from "./hero-combobox.tsx";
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

const SORT_OPTIONS: readonly SelectOption<LevellingSort>[] = [
  { label: "Biggest gain first", value: "gain" },
  { label: "Fewest levels to max", value: "levels" },
  { label: "Best fit at max", value: "fit" },
  { label: "Highest rarity", value: "rarity" },
];

const LevellingFooter = ({ review }: { review: ItemReview }) =>
  review.worthLevelling === null ? null : (
    <span className="min-w-0 truncate">
      {heroName(review.worthLevelling.heroId)}:{" "}
      {formatFit(review.worthLevelling.currentFit)} now →{" "}
      {formatFit(review.worthLevelling.potentialFit)} at max
    </span>
  );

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
    () =>
      items
        .filter((item) => matchesLevelling(item, filters))
        .toSorted(LEVELLING_SORTERS[sort]),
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
        description="Levelled to max, these would beat what their best hero wears now."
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
