import type { Build } from "@hoh-tools/equipment/builds";
import { currentBuild } from "@hoh-tools/equipment/builds";
import {
  className,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { automaticPlan } from "@hoh-tools/equipment/relevance";
import type { PlanOverrides } from "@hoh-tools/equipment/relevance";
import {
  bestBuildScore,
  buildFit,
  buildScore,
} from "@hoh-tools/equipment/score";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { activeSets } from "@hoh-tools/equipment/stats";
import { FALLBACK_MODE, heroTier } from "@hoh-tools/equipment/strength";
import { Button } from "@hoh-tools/ui/components/button";
import { cn } from "@hoh-tools/ui/lib/utils";
import { ArrowLeft, Eraser } from "lucide-react";
import { useMemo } from "react";

import { BattlePicker } from "./battle-picker.tsx";
import { SetBadges, SlotCards } from "./build-cards.tsx";
import { Segmented } from "./controls.tsx";
import { EncounterSummary } from "./encounter-summary.tsx";
import { EncounterTuning, Matchup } from "./encounter-tuning.tsx";
import { EquipButton } from "./equip-controls.tsx";
import type { Equipping } from "./equip-controls.tsx";
import { planEquip } from "./equip-plan.ts";
import { formatFit, formatGain, formatScore } from "./format.ts";
import { optimizeHero } from "./hero-optimizer-model.ts";
import type { HeroEncounter, HeroSetup } from "./hero-optimizer-model.ts";
import { PLAN_LABELS, planChoice, setPlanChoice } from "./hero-plans.ts";
import type { PlanChoice } from "./hero-plans.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import { TakingOption, TuningToggles } from "./optimizer-options.tsx";
import { StatPriorityEditor } from "./stat-priority-editor.tsx";
import { useHeroSetup } from "./use-hero-setup.ts";
import { useTeamSetup } from "./use-team-setup.ts";

const ICON_SIZE = 18;

const BuildSection = ({
  build,
  current,
  equipping,
  heroId,
  items,
  mode,
  rank,
}: {
  build: Build;
  current: readonly OwnedItem[];
  equipping: Equipping | null;
  heroId: string;
  /** Everything owned, to know who wears what. */
  items: readonly OwnedItem[];
  mode: StatMode;
  rank: number;
}) => (
  <section aria-label={`Build ${rank}`} className="flex flex-col gap-2">
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
          : "No better than now"}
      </span>
      {equipping !== null && (
        <span className="ml-auto">
          <EquipButton
            {...equipping}
            label="Equip"
            plan={planEquip([{ heroId, items: build.items }], items)}
            title={`Equip build ${rank} on ${heroName(heroId)}?`}
          />
        </span>
      )}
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

const HeroHeading = ({
  hero,
  onBack,
}: {
  hero: OwnedHero;
  onBack: () => void;
}) => {
  const def = heroById(hero.id);
  return (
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
        size={ICON_SIZE}
        title={colorName(def?.color ?? "")}
      />
      <h3 className="text-sm font-semibold">{heroName(hero.id)}</h3>
      <span className="text-muted-foreground flex items-center gap-1">
        <ClassIcon classId={def?.class ?? ""} size={ICON_SIZE} />
        <span title="The tier is from the game's hero list for the campaign">
          {className(def?.class ?? "")} · Lv {hero.level} · Tier{" "}
          {heroTier(hero, FALLBACK_MODE)}
        </span>
      </span>
    </div>
  );
};

/** Whether items are kept for the hero, instead of offered for sale. */
const PlanPicker = ({
  hero,
  onChange,
  overrides,
  wearsGear,
}: {
  hero: OwnedHero;
  onChange: (change: (plans: PlanOverrides) => PlanOverrides) => void;
  overrides: PlanOverrides;
  wearsGear: boolean;
}) => {
  const automatic = PLAN_LABELS[automaticPlan(hero, wearsGear)];
  const options: readonly {
    description: string;
    id: PlanChoice;
    label: string;
  }[] = [
    {
      description: "In use with gear on, else by the hero's campaign tier",
      id: "auto",
      label: `Automatic (${automatic})`,
    },
    {
      description: "Keep the best items for this hero",
      id: "later",
      label: PLAN_LABELS.later,
    },
    {
      description: "Keep no spare items for this hero",
      id: "unlikely",
      label: PLAN_LABELS.unlikely,
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-muted-foreground font-medium">Plan</span>
      <Segmented
        label="Plan"
        onChange={(choice) => {
          onChange((plans) => setPlanChoice(plans, hero.id, choice));
        }}
        options={options}
        value={planChoice(overrides, hero.id)}
      />
      <span className="text-muted-foreground">
        Decides whether spare items are kept for this hero or offered for sale.
      </span>
    </div>
  );
};

/** The picked battle, and what it means for the hero in their lane. */
const EncounterSection = ({
  encounter,
  heroId,
  onLaneChange,
}: {
  encounter: HeroEncounter;
  heroId: string;
  onLaneChange: (lane: number) => void;
}) => {
  const { battle, isAllowed, lane, matchup } = encounter;
  const twoLanes = battle.lanes.length > 1;
  return (
    <>
      <EncounterSummary battle={battle} />
      {(twoLanes || matchup !== null) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {twoLanes && (
            <Segmented
              label="Lane"
              onChange={onLaneChange}
              options={battle.lanes.map(({ index }) => ({
                id: index,
                label: `Lane ${index + 1}`,
              }))}
              value={lane}
            />
          )}
          <Matchup matchup={matchup} />
        </div>
      )}
      {!isAllowed && (
        <p className="text-amber-700 dark:text-amber-400">
          {heroName(heroId)} can&apos;t be placed in this{" "}
          {twoLanes ? "lane" : "battle"}. The builds below only show what would
          suit it.
        </p>
      )}
    </>
  );
};

/** Why there are no builds. */
const noBuildsText = (setup: HeroSetup, canScore: boolean): string => {
  if (!canScore) {
    return "No stat counts for this hero, so no gear can be suggested.";
  }
  return setup.allowTaking
    ? "No full build is possible: some slot has no item at all."
    : "No full build is possible with free items: some slot has none. Allow items worn by other heroes to see more.";
};

/** A hero's gear, and the best builds for them alone: for any battle or for a picked one. */
export const HeroDetail = ({
  equipping,
  hero,
  items,
  mode,
  onBack,
  onPlansChange,
  overrides,
  server,
}: {
  equipping: Equipping | null;
  hero: OwnedHero;
  items: readonly OwnedItem[];
  mode: StatMode;
  onBack: () => void;
  onPlansChange: (change: (plans: PlanOverrides) => PlanOverrides) => void;
  /** The player's own plans for heroes. */
  overrides: PlanOverrides;
  server: string | null;
}) => {
  const [setup, update] = useHeroSetup(server);
  // The team optimizer's stat priorities: a hero has one set of them.
  const [{ statPriorities }, updateTeam] = useTeamSetup(server);
  const levels = statPriorities[hero.id];
  const { builds, encounter, weights } = useMemo(
    () => optimizeHero(hero, items, { levels, mode, setup }),
    [hero, items, levels, mode, setup]
  );
  const current = currentBuild(hero.id, items);
  const currentScore = buildScore(current, weights, mode);

  return (
    <div className="flex flex-col gap-4">
      <HeroHeading hero={hero} onBack={onBack} />
      <PlanPicker
        hero={hero}
        onChange={onPlansChange}
        overrides={overrides}
        wearsGear={current.length > 0}
      />
      <section aria-label="Optimize" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-64 flex-1">
            <BattlePicker
              difficulty={setup.difficulty}
              label="Optimize for"
              onDifficultyChange={(difficulty) => {
                update((previous) => ({ ...previous, difficulty }));
              }}
              onStageChange={(stageId) => {
                update((previous) => ({ ...previous, lane: null, stageId }));
              }}
              placeholder="General purpose: search a battle to optimize for it"
              stageId={setup.stageId}
            />
          </div>
          {encounter !== null && (
            <Button
              onClick={() => {
                update((previous) => ({
                  ...previous,
                  lane: null,
                  stageId: null,
                }));
              }}
              size="sm"
              title="Optimize for any battle again"
              variant="ghost"
            >
              <Eraser aria-hidden data-icon="inline-start" />
              General purpose
            </Button>
          )}
        </div>
        {encounter !== null && (
          <EncounterSection
            encounter={encounter}
            heroId={hero.id}
            onLaneChange={(lane) => {
              update((previous) => ({ ...previous, lane }));
            }}
          />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <TakingOption
            checked={setup.allowTaking}
            label="Take items worn by other heroes"
            onChange={(allowTaking) => {
              update((previous) => ({ ...previous, allowTaking }));
            }}
          />
          {encounter !== null && (
            <TuningToggles
              disabled={setup.disabled}
              onChange={(disabled) => {
                update((previous) => ({ ...previous, disabled }));
              }}
            />
          )}
        </div>
        <div className="max-w-xl">
          <StatPriorityEditor
            hero={hero}
            onChange={(change) => {
              updateTeam((team) => ({
                ...team,
                statPriorities: change(team.statPriorities),
              }));
            }}
            priorities={statPriorities}
          />
        </div>
        {encounter !== null && (
          <EncounterTuning
            disabled={new Set(setup.disabled)}
            factors={encounter.factors}
            weights={weights}
          />
        )}
      </section>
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
          {noBuildsText(setup, bestBuildScore(weights) > 0)}
        </p>
      ) : (
        builds.map((build, index) => (
          <BuildSection
            build={build}
            current={current}
            equipping={equipping}
            heroId={hero.id}
            items={items}
            key={build.items.map((item) => item.id).join("-")}
            mode={mode}
            rank={index + 1}
          />
        ))
      )}
    </div>
  );
};
