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
} from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { HeroPlan, PlanOverrides } from "@hoh-tools/equipment/relevance";
import { buildFit, buildScore } from "@hoh-tools/equipment/score";
import type { StatMode } from "@hoh-tools/equipment/stats";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hoh-tools/ui/components/table";
import { useVirtualGrid } from "@hoh-tools/ui/hooks/use-virtual-grid";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useCallback, useMemo, useState } from "react";

import type { Equipping } from "./equip-controls.tsx";
import { matchesHero, NO_HERO_FILTERS } from "./filters.ts";
import type { HeroFilters } from "./filters.ts";
import { formatFit, formatGain } from "./format.ts";
import { HeroCombobox } from "./hero-combobox.tsx";
import { HeroDetail } from "./hero-detail.tsx";
import { PLAN_LABELS } from "./hero-plans.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import { MultiToggle } from "./multi-toggle.tsx";
import type { MultiToggleOption } from "./multi-toggle.tsx";

const FILTER_ICON_SIZE = 18;
const ROW_CLASS_ICON_SIZE = 18;
const ROW_ELEMENT_ICON_SIZE = 18;
/** About the height of a table row, before it is measured. */
const ROW_HEIGHT = 35;
const COLUMN_COUNT = 6;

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
  /** Undefined for heroes the game has no recommendation for. */
  plan: HeroPlan | undefined;
  rated: boolean;
  /** Pieces the hero wears now. */
  worn: number;
}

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
}) => {
  const { entries, itemProps, listProps } = useVirtualGrid({
    count: rows.length,
    estimateRowHeight: ROW_HEIGHT,
    getKey: useCallback((index: number) => rows[index]?.hero.id ?? "", [rows]),
  });
  return (
    <Table aria-rowcount={rows.length + 1} className="table-fixed">
      <TableHeader>
        <TableRow aria-rowindex={1}>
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
      <TableBody {...listProps}>
        {entries.map((entry) => {
          if (entry.kind === "spacer") {
            return (
              <tr aria-hidden key={entry.key}>
                {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a blank row */}
                <td colSpan={COLUMN_COUNT} style={{ height: entry.height }} />
              </tr>
            );
          }
          const row = rows[entry.index];
          return (
            <TableRow
              aria-rowindex={entry.index + 2}
              className={cn(
                "relative border-l-2 border-l-transparent",
                COLOR_EDGE[row.color]
              )}
              key={row.hero.id}
              {...itemProps(entry.index)}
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
                  {row.plan !== undefined && row.plan !== "inUse" && (
                    <span className="text-muted-foreground hidden shrink-0 @md:inline">
                      {PLAN_LABELS[row.plan]}
                    </span>
                  )}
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
          );
        })}
      </TableBody>
    </Table>
  );
};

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
        plan: plans[hero.id],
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
  }, [builds, heroes, items, mode, plans]);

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
