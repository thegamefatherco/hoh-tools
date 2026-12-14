import type { Build } from "@hoh-tools/equipment/builds";
import { currentBuild } from "@hoh-tools/equipment/builds";
import {
  CLASS_IDS,
  className,
  colorName,
  HERO_COLORS,
  heroById,
  heroName,
  heroWeights,
  setDescription,
  setName,
  SLOT_IDS,
  slotName,
} from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { buildFit, buildScore } from "@hoh-tools/equipment/score";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { activeSets } from "@hoh-tools/equipment/stats";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hoh-tools/ui/components/table";
import { cn } from "@hoh-tools/ui/lib/utils";
import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";

import { matchesHero, NO_HERO_FILTERS } from "./filters.ts";
import type { HeroFilters } from "./filters.ts";
import { formatFit, formatGain, formatScore } from "./format.ts";
import { HeroCombobox } from "./hero-combobox.tsx";
import { ClassIcon, ElementIcon, SetIcon, SlotIcon } from "./icons.tsx";
import { ItemCard } from "./item-card.tsx";
import { MultiToggle } from "./multi-toggle.tsx";
import type { MultiToggleOption } from "./multi-toggle.tsx";

const FILTER_ICON_SIZE = 18;
const ROW_CLASS_ICON_SIZE = 18;
const ROW_ELEMENT_ICON_SIZE = 18;
const SET_BADGE_ICON_SIZE = 16;

/** Left edge of a hero row, in the hero's element colour. */
const COLOR_EDGE: Readonly<Record<string, string>> = {
  blue: "border-l-sky-500",
  green: "border-l-emerald-500",
  purple: "border-l-violet-500",
  red: "border-l-red-500",
  yellow: "border-l-amber-400",
};

const CLASS_OPTIONS: readonly MultiToggleOption<string>[] = CLASS_IDS.map(
  (classId) => ({
    icon: <ClassIcon classId={classId} size={FILTER_ICON_SIZE} />,
    label: className(classId),
    value: classId,
  })
);
const COLOR_OPTIONS: readonly MultiToggleOption<string>[] = HERO_COLORS.map(
  (color) => ({
    icon: <ElementIcon color={color} size={FILTER_ICON_SIZE} />,
    label: colorName(color),
    value: color,
  })
);

interface HeroRow {
  best: Build | undefined;
  classId: string;
  color: string;
  currentFit: number;
  hero: OwnedHero;
  rated: boolean;
  /** Pieces the hero wears now. */
  worn: number;
}

export const SetBadges = ({ sets }: { sets: readonly string[] }) =>
  sets.length === 0 ? (
    <span className="text-muted-foreground">No set bonus</span>
  ) : (
    <span className="flex flex-wrap gap-1">
      {sets.map((set) => (
        <span
          className="bg-secondary text-secondary-foreground flex items-center gap-1 px-1.5 py-0.5"
          key={set}
          title={setDescription(set)}
        >
          <SetIcon set={set} size={SET_BADGE_ICON_SIZE} />
          {setName(set)}
        </span>
      ))}
    </span>
  );

/** One card per slot, changed slots highlighted; a grid on wide screens. */
export const SlotCards = ({
  current,
  heroId,
  items,
  mode,
}: {
  current?: readonly OwnedItem[];
  heroId: string;
  items: readonly OwnedItem[];
  mode: StatMode;
}) => (
  <ul className="grid gap-2 @xl:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-5">
    {SLOT_IDS.map((slot) => {
      const item = items.find((candidate) => candidate.slot === slot);
      const before = current?.find((candidate) => candidate.slot === slot);
      const changed = current !== undefined && item?.id !== before?.id;
      const takenFrom =
        item !== undefined && item.heroId !== null && item.heroId !== heroId
          ? item.heroId
          : null;
      return (
        <li className="flex" key={slot}>
          {item === undefined ? (
            <div className="border-border text-muted-foreground flex flex-1 items-center gap-2 border border-dashed p-2">
              <SlotIcon size={FILTER_ICON_SIZE} slot={slot} />
              {slotName(slot)}: empty
            </div>
          ) : (
            <ItemCard
              className={cn("flex-1", changed && "border-primary/60")}
              item={item}
              mode={mode}
              showOwner={false}
            >
              {changed && <span className="text-primary">New</span>}
              {takenFrom !== null && (
                <span className="text-amber-700 dark:text-amber-400">
                  From {heroName(takenFrom)}
                </span>
              )}
            </ItemCard>
          )}
        </li>
      );
    })}
  </ul>
);

const BuildSection = ({
  build,
  current,
  heroId,
  mode,
  rank,
}: {
  build: Build;
  current: readonly OwnedItem[];
  heroId: string;
  mode: StatMode;
  rank: number;
}) => (
  <section aria-label={`Build ${rank}`} className="flex flex-col gap-2">
    <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h4 className="font-semibold">Build {rank}</h4>
      <span className="tabular-nums">
        Fit {formatFit(build.fit)} · score {formatScore(build.score)}
      </span>
      <span
        className={cn(
          "tabular-nums",
          build.gain > 0
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-muted-foreground"
        )}
      >
        {build.gain > 0
          ? `${formatGain(build.gain, build.gainRatio)} vs now`
          : "Same as now"}
      </span>
    </header>
    <SetBadges sets={build.sets} />
    <SlotCards
      current={current}
      heroId={heroId}
      items={build.items}
      mode={mode}
    />
  </section>
);

const HeroDetail = ({
  builds,
  hero,
  items,
  mode,
  onBack,
}: {
  builds: readonly Build[];
  hero: OwnedHero;
  items: readonly OwnedItem[];
  mode: StatMode;
  onBack: () => void;
}) => {
  const def = heroById(hero.id);
  const current = currentBuild(hero.id, items);
  const weights = heroWeights(hero);
  const currentScore = buildScore(current, weights, mode);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          aria-label="Back to heroes"
          onClick={onBack}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowLeft aria-hidden />
        </Button>
        <ElementIcon
          color={def?.color ?? ""}
          size={ROW_ELEMENT_ICON_SIZE}
          title={colorName(def?.color ?? "")}
        />
        <h3 className="text-sm font-semibold">{heroName(hero.id)}</h3>
        <span className="text-muted-foreground flex items-center gap-1">
          <ClassIcon classId={def?.class ?? ""} size={ROW_CLASS_ICON_SIZE} />
          {className(def?.class ?? "")} · Lv {hero.level}
        </span>
      </div>
      <section aria-label="Worn now" className="flex flex-col gap-2">
        <header className="flex flex-wrap items-baseline gap-x-3">
          <h4 className="font-semibold">Worn now</h4>
          <span className="tabular-nums">
            Fit {formatFit(buildFit(currentScore, weights))} · score{" "}
            {formatScore(currentScore)}
          </span>
        </header>
        <SetBadges sets={activeSets(current)} />
        <SlotCards heroId={hero.id} items={current} mode={mode} />
      </section>
      {builds.length === 0 ? (
        <p className="text-muted-foreground">
          No full build is possible: some slot has no item at all.
        </p>
      ) : (
        builds.map((build, index) => (
          <BuildSection
            build={build}
            current={current}
            heroId={hero.id}
            key={build.items.map((item) => item.id).join("-")}
            mode={mode}
            rank={index + 1}
          />
        ))
      )}
    </div>
  );
};

const HeroFiltersBar = ({
  filters,
  heroes,
  onChange,
  onSelect,
}: {
  filters: HeroFilters;
  /** Heroes the class and colour toggles let through, in table order. */
  heroes: readonly OwnedHero[];
  onChange: (patch: Partial<HeroFilters>) => void;
  onSelect: (heroId: string) => void;
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <HeroCombobox
      className="w-full @xl:w-80"
      heroes={heroes}
      inputValue={filters.query}
      label="Search heroes"
      onChange={(hero) => {
        if (hero !== null) {
          onSelect(hero.id);
        }
      }}
      onInputValueChange={(query) => {
        onChange({ query });
      }}
      placeholder="Search heroes: name, class or colour"
      value={null}
    />
    <MultiToggle
      iconOnly
      label="Class"
      onChange={(classes) => {
        onChange({ classes });
      }}
      options={CLASS_OPTIONS}
      value={filters.classes}
    />
    <MultiToggle
      iconOnly
      label="Colour"
      onChange={(colors) => {
        onChange({ colors });
      }}
      options={COLOR_OPTIONS}
      value={filters.colors}
    />
  </div>
);

const FitCell = ({ row }: { row: HeroRow }) => {
  if (!row.rated) {
    return <span className="text-muted-foreground">No rating</span>;
  }
  if (row.worn === 0) {
    return <span className="text-muted-foreground">Nothing worn</span>;
  }
  return <>{formatFit(row.currentFit)}</>;
};

const GainCell = ({ best }: { best: Build | undefined }) =>
  best !== undefined && best.gain > 0 ? (
    <span className="text-emerald-700 dark:text-emerald-400">
      {formatGain(best.gain, best.gainRatio)}
    </span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );

const HeroTable = ({
  onSelect,
  rows,
}: {
  onSelect: (heroId: string) => void;
  rows: readonly HeroRow[];
}) => (
  <Table className="table-fixed">
    <TableHeader>
      <TableRow>
        <TableHead className="w-8 px-1.5">
          <span className="sr-only">Class</span>
        </TableHead>
        <TableHead>Hero</TableHead>
        <TableHead className="hidden w-32 @md:table-cell">Class</TableHead>
        <TableHead className="w-10 text-right">Lv</TableHead>
        <TableHead className="w-24 text-right">Fit now</TableHead>
        <TableHead className="w-16 text-right">Gain</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {rows.map((row) => (
        <TableRow
          className={cn(
            "relative border-l-2 border-l-transparent",
            COLOR_EDGE[row.color]
          )}
          key={row.hero.id}
        >
          <TableCell className="px-1.5">
            <ClassIcon
              classId={row.classId}
              className="text-muted-foreground"
              size={ROW_CLASS_ICON_SIZE}
              title={className(row.classId)}
            />
          </TableCell>
          <TableCell>
            <span className="flex min-w-0 items-center gap-1.5">
              <ElementIcon
                color={row.color}
                size={ROW_ELEMENT_ICON_SIZE}
                title={colorName(row.color)}
              />
              <button
                className="focus-visible:after:ring-ring min-w-0 truncate text-left font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset"
                onClick={() => {
                  onSelect(row.hero.id);
                }}
                type="button"
              >
                {heroName(row.hero.id)}
              </button>
            </span>
          </TableCell>
          <TableCell className="text-muted-foreground hidden truncate @md:table-cell">
            {className(row.classId)}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {row.hero.level}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            <FitCell row={row} />
          </TableCell>
          <TableCell className="text-right tabular-nums">
            <GainCell best={row.best} />
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);

/** Unlocked heroes, most to gain first; selecting one shows its gear and best builds. */
export const HeroesPanel = ({
  builds,
  heroes,
  items,
  mode,
  onSelect,
  selectedId,
}: {
  builds: Readonly<Record<string, Build[]>>;
  heroes: readonly OwnedHero[];
  items: readonly OwnedItem[];
  mode: StatMode;
  onSelect: (heroId: string | null) => void;
  selectedId: string | null;
}) => {
  const [filters, setFilters] = useState<HeroFilters>(NO_HERO_FILTERS);

  const rows = useMemo((): HeroRow[] => {
    const list = heroes.map((hero): HeroRow => {
      const def = heroById(hero.id);
      const weights = heroWeights(hero);
      const worn = currentBuild(hero.id, items);
      const score = buildScore(worn, weights, mode);
      return {
        best: builds[hero.id]?.[0],
        classId: def?.class ?? "",
        color: def?.color ?? "",
        currentFit: buildFit(score, weights),
        hero,
        rated: Object.keys(weights).length > 0,
        worn: worn.length,
      };
    });
    // Heroes in use (wearing gear) first, then the ones with most to gain.
    return list.toSorted(
      (left, right) =>
        Number(right.rated) - Number(left.rated) ||
        Number(right.worn > 0) - Number(left.worn > 0) ||
        (right.best?.gain ?? 0) - (left.best?.gain ?? 0) ||
        heroName(left.hero.id).localeCompare(heroName(right.hero.id))
    );
  }, [builds, heroes, items, mode]);

  const visible = useMemo(
    () => rows.filter((row) => matchesHero(row.hero.id, filters)),
    [filters, rows]
  );
  const pickable = useMemo(
    () =>
      rows
        .filter((row) => matchesHero(row.hero.id, { ...filters, query: "" }))
        .map((row) => row.hero),
    [filters, rows]
  );

  const selected = heroes.find((hero) => hero.id === selectedId);
  if (selected !== undefined) {
    return (
      <HeroDetail
        builds={builds[selected.id] ?? []}
        hero={selected}
        items={items}
        mode={mode}
        onBack={() => {
          onSelect(null);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <HeroFiltersBar
        filters={filters}
        heroes={pickable}
        onChange={(patch) => {
          setFilters((previous) => ({ ...previous, ...patch }));
        }}
        onSelect={onSelect}
      />
      <p className="text-muted-foreground" role="status">
        {visible.length} of {rows.length} heroes · wearing gear first
      </p>
      {visible.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center">
          No hero matches these filters.
        </p>
      ) : (
        <HeroTable onSelect={onSelect} rows={visible} />
      )}
    </div>
  );
};
