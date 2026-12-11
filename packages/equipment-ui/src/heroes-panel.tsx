import type { Build } from "@hoh-tools/equipment/builds";
import { currentBuild } from "@hoh-tools/equipment/builds";
import {
  className,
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
import { cn } from "@hoh-tools/ui/lib/utils";
import { ArrowLeft } from "lucide-react";
import { useMemo } from "react";

import { formatEmbers, formatFit, formatGain, formatScore } from "./format.ts";
import { ItemSummary } from "./item-summary.tsx";

interface HeroRow {
  best: Build | undefined;
  currentFit: number;
  hero: OwnedHero;
  rated: boolean;
  /** Pieces the hero wears now. */
  worn: number;
}

const SetBadges = ({ sets }: { sets: readonly string[] }) =>
  sets.length === 0 ? (
    <span className="text-muted-foreground">No set bonus</span>
  ) : (
    <span className="flex flex-wrap gap-1">
      {sets.map((set) => (
        <span
          className="bg-secondary text-secondary-foreground px-1.5 py-0.5"
          key={set}
          title={setDescription(set)}
        >
          {setName(set)}
        </span>
      ))}
    </span>
  );

const SlotRows = ({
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
  <ul className="flex flex-col">
    {SLOT_IDS.map((slot) => {
      const item = items.find((candidate) => candidate.slot === slot);
      const before = current?.find((candidate) => candidate.slot === slot);
      const changed = current !== undefined && item?.id !== before?.id;
      return (
        <li
          className={cn(
            "border-border flex gap-2 border-b py-1 last:border-b-0",
            changed && "bg-primary/5"
          )}
          key={slot}
        >
          <span className="text-muted-foreground w-14 shrink-0">
            {slotName(slot)}
          </span>
          {item === undefined ? (
            <span className="text-muted-foreground">Empty</span>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col">
              <ItemSummary item={item} mode={mode} showOwner={false} />
              {item.heroId !== null && item.heroId !== heroId && (
                <span className="text-amber-700 dark:text-amber-400">
                  From {heroName(item.heroId)}
                </span>
              )}
            </div>
          )}
        </li>
      );
    })}
  </ul>
);

const BuildCard = ({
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
  <section
    aria-label={`Build ${rank}`}
    className="border-border flex flex-col gap-2 border p-2"
  >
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
      {build.unequipEmbers > 0 && (
        <span className="text-muted-foreground ml-auto tabular-nums">
          Unequip cost {formatEmbers(build.unequipEmbers)} embers
        </span>
      )}
    </header>
    <SetBadges sets={build.sets} />
    <SlotRows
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
  const current = currentBuild(hero.id, items);
  const weights = heroWeights(hero);
  const currentScore = buildScore(current, weights, mode);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button
          aria-label="Back to heroes"
          onClick={onBack}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowLeft aria-hidden />
        </Button>
        <h3 className="text-sm font-semibold">{heroName(hero.id)}</h3>
        <span className="text-muted-foreground">
          {className(heroById(hero.id)?.class ?? "")} · Lv {hero.level}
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
        <SlotRows heroId={hero.id} items={current} mode={mode} />
      </section>
      {builds.length === 0 ? (
        <p className="text-muted-foreground">
          No full build is possible: some slot has no item at all.
        </p>
      ) : (
        builds.map((build, index) => (
          <BuildCard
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
  const rows = useMemo((): HeroRow[] => {
    const list = heroes.map((hero): HeroRow => {
      const weights = heroWeights(hero);
      const worn = currentBuild(hero.id, items);
      const score = buildScore(worn, weights, mode);
      return {
        best: builds[hero.id]?.[0],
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
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground flex justify-between gap-2 px-1">
        <span>Heroes wearing gear first</span>
        <span>Fit now · best gain</span>
      </p>
      <ul aria-label="Heroes" className="flex flex-col">
        {rows.map(({ best, currentFit, hero, rated, worn }) => (
          <li className="border-border border-b last:border-b-0" key={hero.id}>
            <button
              className="hover:bg-muted flex w-full items-baseline gap-2 px-1 py-1.5 text-left"
              onClick={() => {
                onSelect(hero.id);
              }}
              type="button"
            >
              <span className="min-w-0 flex-1 truncate font-medium">
                {heroName(hero.id)}
              </span>
              <span className="text-muted-foreground shrink-0">
                {className(heroById(hero.id)?.class ?? "")} · Lv {hero.level}
              </span>
              {rated ? (
                <span className="w-28 shrink-0 text-right tabular-nums">
                  {worn === 0 ? (
                    <span className="text-muted-foreground">Nothing worn</span>
                  ) : (
                    formatFit(currentFit)
                  )}
                  {best !== undefined && best.gain > 0 && (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {" "}
                      {formatGain(best.gain, best.gainRatio)}
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-muted-foreground w-28 shrink-0 text-right">
                  No rating
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
