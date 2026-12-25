import { stageById } from "@hoh-tools/battles/data";
import type { HuntTier } from "@hoh-tools/battles/data";
import { colorName, heroName } from "@hoh-tools/equipment/data";
import { Button } from "@hoh-tools/ui/components/button";
import { cn } from "@hoh-tools/ui/lib/utils";
import { Check, Shield } from "lucide-react";

import { stagePreview } from "./battle-preview.ts";
import { HeroEntry } from "./hero-entry.tsx";
import type { HuntPlan, PlannedBattle } from "./hunt-search.ts";
import { ElementIcon } from "./icons.tsx";

const ICON_SIZE = 16;

const plural = (count: number, word: string, many = `${word}s`): string =>
  `${count} ${count === 1 ? word : many}`;

const Enemies = ({ battle }: { battle: PlannedBattle }) => {
  const stage = stageById(battle.battle.id);
  const preview = stage === undefined ? null : stagePreview(stage);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="text-muted-foreground">Against</span>
      <span className="flex items-center gap-0.5">
        {preview?.colors.map((color) => (
          <ElementIcon
            color={color}
            key={color}
            size={ICON_SIZE}
            title={colorName(color)}
          />
        ))}
      </span>
      {preview !== null && (
        <span className="text-muted-foreground tabular-nums">
          {plural(preview.waves, "wave")}
          {preview.levels !== null && ` · up to Lv ${preview.levels[1]}`}
        </span>
      )}
      {battle.enemyHeroes.length > 0 && (
        <>
          <span className="bg-destructive/15 text-destructive px-1.5 font-medium">
            {plural(battle.enemyHeroes.length, "enemy hero", "enemy heroes")}
          </span>
          <span className="text-muted-foreground min-w-0">
            {battle.enemyHeroes.map(heroName).join(", ")}
          </span>
        </>
      )}
    </div>
  );
};

const BattleRow = ({
  battle,
  isDone,
  onGear,
}: {
  battle: PlannedBattle;
  isDone: boolean;
  onGear: (battle: PlannedBattle) => void;
}) => {
  const name = `Stage ${battle.stage + 1}, encounter ${battle.encounter}`;
  return (
    <li
      className={cn(
        "border-border flex flex-wrap items-start gap-x-3 gap-y-1 border-t py-2",
        isDone && "opacity-60"
      )}
    >
      <span
        className="flex w-8 shrink-0 items-center gap-1 font-medium tabular-nums"
        title={name}
      >
        <span className="sr-only">{name}</span>
        <span aria-hidden>{battle.encounter}</span>
        {isDone && <Check aria-label="Done" className="size-3.5" />}
      </span>
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
        <Enemies battle={battle} />
        <ul className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
          {battle.heroes.map(({ hero, tier }) => (
            <HeroEntry hero={hero} key={hero.id} tier={tier} />
          ))}
        </ul>
        {(battle.emptySlots > 0 || battle.missingRoles.length > 0) && (
          <p className="text-amber-700 dark:text-amber-400">
            {[
              ...(battle.emptySlots > 0
                ? [plural(battle.emptySlots, "empty slot")]
                : []),
              ...battle.missingRoles.map((role) => `no ${role}`),
            ].join(" · ")}
          </p>
        )}
      </div>
      <Button
        aria-label={`Gear the team for ${name}`}
        disabled={battle.heroes.length === 0}
        onClick={() => {
          onGear(battle);
        }}
        size="sm"
        title="Open this battle in the Team optimizer with these heroes placed"
        variant="outline"
      >
        Gear this team
      </Button>
    </li>
  );
};

/** The plan, stage by stage in playing order, with the healing shrines in between. */
export const HuntResults = ({
  nextBattle,
  onGear,
  plan,
  tier,
}: {
  /** Index of the battle the player is at: the ones before are done. */
  nextBattle: number;
  onGear: (battle: PlannedBattle) => void;
  plan: HuntPlan;
  tier: HuntTier;
}) => {
  const byId = new Map(
    plan.battles.map((battle) => [battle.battle.id, battle])
  );
  return (
    <div className="flex flex-col gap-3">
      {tier.stages.map((encounters, stage) => {
        const first = encounters.findIndex(
          (encounter) => encounter.battle !== null && byId.has(encounter.battle)
        );
        if (first === -1) {
          return null;
        }
        return (
          <section
            aria-label={`Stage ${stage + 1}`}
            className="border-border border px-3 pt-3 pb-1"
            // Stages have no id; their position is what the game shows.
            // oxlint-disable-next-line react/no-array-index-key
            key={stage}
          >
            <h3 className="pb-2 font-semibold">Stage {stage + 1}</h3>
            <ol>
              {encounters.slice(first).map((encounter) => {
                const battle =
                  encounter.battle === null
                    ? undefined
                    : byId.get(encounter.battle);
                return battle === undefined ? (
                  <li
                    className="border-border text-muted-foreground flex items-center gap-x-3 border-t py-1"
                    key={encounter.id}
                  >
                    <span className="w-8 shrink-0 tabular-nums">
                      {encounter.id + 1}
                    </span>
                    <Shield aria-hidden className="size-3.5" />
                    Healing shrine (negotiation)
                  </li>
                ) : (
                  <BattleRow
                    battle={battle}
                    isDone={battle.index < nextBattle}
                    key={encounter.id}
                    onGear={onGear}
                  />
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
};
