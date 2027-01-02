import type { OwnedHero } from "@hoh-tools/equipment/model";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import { useMemo, useState } from "react";

import { filterLevelling, NO_LEVELLING_FILTERS } from "./filters.ts";
import type { LevellingFilters } from "./filters.ts";
import { formatFit } from "./format.ts";
import { HeroCombobox } from "./hero-combobox.tsx";
import { PLAN_LABELS, plannedHeroName } from "./hero-plans.ts";
import { LEVELLING_TABLE } from "./item-columns.tsx";
import {
  ItemsHeader,
  ItemTable,
  ItemToolbar,
  SelectFilter,
  useItemTable,
} from "./item-table.tsx";
import type { SelectOption } from "./item-table.tsx";
import { byGain, levellingHeroIds, levellingItems } from "./levelling-model.ts";
import { pickableHeroes } from "./team-model.ts";
import type { LockToggles } from "./use-lock-toggles.ts";

const PLAN_OPTIONS: readonly SelectOption<LevellingFilters["plan"]>[] = [
  { label: "In use or later", value: "all" },
  { label: PLAN_LABELS.inUse, value: "inUse" },
  { label: PLAN_LABELS.later, value: "later" },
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
  /** Outside the table: the hero and the plan must be of the same advice. */
  const [filters, setFilters] =
    useState<LevellingFilters>(NO_LEVELLING_FILTERS);

  const items = useMemo(() => levellingItems(review), [review]);
  const pickable = useMemo(() => {
    const ids = levellingHeroIds(items);
    return pickableHeroes(heroes).filter((hero) => ids.has(hero.id));
  }, [heroes, items]);
  const advised = useMemo(
    () => filterLevelling(items, filters).toSorted(byGain),
    [filters, items]
  );
  const { list, ref } = useItemTable(LEVELLING_TABLE, advised);

  const update = (patch: Partial<LevellingFilters>): void => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };

  const resetFilters = (): void => {
    setFilters(NO_LEVELLING_FILTERS);
  };

  return (
    <section
      aria-label="Worth levelling"
      className="flex min-w-0 flex-col gap-2"
      ref={ref}
    >
      <ItemsHeader
        description="Levelled to max, these would beat what a hero wears now. Heroes in use come first; Later marks strong heroes without gear yet."
        title="Worth levelling"
      />
      <ItemToolbar
        hasOtherFilters={filters.heroId !== null || filters.plan !== "all"}
        list={list}
        onReset={resetFilters}
      >
        <HeroCombobox
          className="w-full @xl:w-56"
          heroes={pickable}
          label="Hero to level for"
          onChange={(hero) => {
            update({ heroId: hero?.id ?? null });
          }}
          placeholder="All heroes"
          value={heroes.find((hero) => hero.id === filters.heroId) ?? null}
        />
        <SelectFilter
          label="Heroes in use or for later"
          onChange={(plan) => {
            update({ plan });
          }}
          options={PLAN_OPTIONS}
          value={filters.plan}
        />
      </ItemToolbar>
      <ItemTable
        emptyText="Nothing to level: your heroes already wear their best pieces."
        footer={(item) => <LevellingFooter review={item} />}
        label="Worth levelling"
        list={list}
        locks={locks}
        mode="potential"
        onReset={resetFilters}
        total={items.length}
      />
    </section>
  );
};
