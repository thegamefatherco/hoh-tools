import type { Battle } from "@hoh-tools/battles/data";
import {
  className as classLabel,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Label } from "@hoh-tools/ui/components/label";
import { Check, Square, Wand2 } from "lucide-react";
import { useId } from "react";

import { formatFit } from "./format.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import type { SlotPick, TeamSetup } from "./team-model.ts";
import type { FoundHero, FoundTeam, SearchResult } from "./team-search.ts";
import { useTeamFinder } from "./use-team-finder.ts";

const ICON_SIZE = 16;
const PERCENT = 100;

/** "100%", "98.4%": a team's score next to the best one's. */
const relativeScore = (score: number, best: number): string =>
  `${Number(((score / best) * PERCENT).toFixed(1))}%`;

const Option = ({
  checked,
  label,
  onChange,
  title,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
  title: string;
}) => {
  const id = useId();
  return (
    <span className="flex items-center gap-2" title={title}>
      <Checkbox checked={checked} id={id} onCheckedChange={onChange} />
      <Label htmlFor={id}>{label}</Label>
    </span>
  );
};

const HeroEntry = ({ entry }: { entry: FoundHero }) => {
  const { fit, hero, tier } = entry;
  const def = heroById(hero.id);
  return (
    <li className="flex items-center gap-1">
      <ElementIcon color={def?.color ?? ""} size={ICON_SIZE} />
      <ClassIcon classId={def?.class ?? ""} size={ICON_SIZE} />
      <span className="sr-only">{classLabel(def?.class ?? "")}</span>
      <span className="font-medium">{heroName(hero.id)}</span>
      <span
        className="text-muted-foreground tabular-nums"
        title={`Level ${hero.level}, tier ${tier} in the game's list for this battle, gear fit ${formatFit(fit)}`}
      >
        Lv {hero.level} · {tier}
      </span>
    </li>
  );
};

const isPlaced = (
  team: FoundTeam,
  picks: ReadonlyMap<number, SlotPick>
): boolean =>
  team.heroes.length === picks.size &&
  team.heroes.every(
    (entry) => picks.get(entry.slotId)?.heroId === entry.hero.id
  );

/** The team's heroes, under their lane when the battle has two. */
const TeamHeroes = ({ battle, team }: { battle: Battle; team: FoundTeam }) => {
  const twoLanes = battle.lanes.length > 1;
  return (
    <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
      {battle.lanes.map((lane) => {
        const slotIds = new Set(lane.slots.map((slot) => slot.id));
        return (
          <div className="flex gap-2" key={lane.index}>
            {twoLanes && (
              <span className="text-muted-foreground shrink-0">
                Lane {lane.index + 1}
              </span>
            )}
            <ul className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
              {team.heroes
                .filter((entry) => slotIds.has(entry.slotId))
                .map((entry) => (
                  <HeroEntry entry={entry} key={entry.slotId} />
                ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

const Results = ({
  battle,
  onUse,
  picks,
  result,
}: {
  battle: Battle;
  onUse: (slots: Record<string, SlotPick>) => void;
  picks: ReadonlyMap<number, SlotPick>;
  result: SearchResult;
}) => {
  const [best] = result.teams;
  if (best === undefined) {
    return (
      <p className="text-muted-foreground">
        {result.exact
          ? "None of your heroes may enter this battle."
          : "Stopped before a team was found."}
      </p>
    );
  }
  return (
    <>
      <p className="text-muted-foreground">
        {result.exact
          ? "Proven best by this score."
          : "Search cut short: good teams, but not proven best."}
        {result.missingRoles.length > 0 &&
          ` No slot or hero for: ${result.missingRoles.join(", ")}.`}
      </p>
      <ol className="flex flex-col">
        {result.teams.map((team, index) => {
          const placed = isPlaced(team, picks);
          return (
            <li
              className="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-t py-2"
              key={team.heroes
                .map((entry) => `${entry.slotId}:${entry.hero.id}`)
                .join(",")}
            >
              <span
                className="w-12 shrink-0 font-medium tabular-nums"
                title="Team score next to the best team's"
              >
                {relativeScore(team.score, best.score)}
              </span>
              <TeamHeroes battle={battle} team={team} />
              <Button
                aria-label={
                  placed ? `Team ${index + 1} in use` : `Use team ${index + 1}`
                }
                disabled={placed}
                onClick={() => {
                  onUse(team.slots);
                }}
                size="sm"
                variant="outline"
              >
                {placed && <Check aria-hidden data-icon="inline-start" />}
                {placed ? "In use" : "Use this team"}
              </Button>
            </li>
          );
        })}
      </ol>
    </>
  );
};

/** Finds the strongest teams for the battle among the player's heroes, to place with a click. */
export const TeamFinder = ({
  battle,
  heroes,
  items,
  onChange,
  picks,
  setup,
}: {
  battle: Battle;
  heroes: readonly OwnedHero[];
  items: readonly OwnedItem[];
  onChange: (update: (setup: TeamSetup) => TeamSetup) => void;
  picks: ReadonlyMap<number, SlotPick>;
  setup: TeamSetup;
}) => {
  const { start, state, stop } = useTeamFinder(battle, setup, heroes, items);
  const isRunning = state.status === "running";
  const slotCount = battle.lanes.flatMap((lane) => lane.slots).length;
  const isFull = setup.keepPlaced && picks.size >= slotCount;
  return (
    <section
      aria-label="Team finder"
      className="border-border flex flex-col gap-2 border p-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          disabled={isFull}
          onClick={isRunning ? stop : start}
          size="sm"
          title={
            isFull
              ? "Every slot has a hero: empty one, or don't keep them"
              : undefined
          }
        >
          {isRunning ? (
            <Square aria-hidden data-icon="inline-start" />
          ) : (
            <Wand2 aria-hidden data-icon="inline-start" />
          )}
          {isRunning ? "Stop" : "Find best team"}
        </Button>
        <Option
          checked={setup.keepPlaced}
          label="Keep heroes I placed"
          onChange={(keepPlaced) => {
            onChange((current) => ({ ...current, keepPlaced }));
          }}
          title="Only fill the empty slots"
        />
        <Option
          checked={setup.balanced}
          label="Balanced team"
          onChange={(balanced) => {
            onChange((current) => ({ ...current, balanced }));
          }}
          title="At least one Defender and one Healer or Supporter, where the battle allows it"
        />
      </div>
      <p className="text-muted-foreground">
        Estimated from the game&apos;s hero tiers, levels, colours and your
        gear. It doesn&apos;t simulate the battle or hero synergies.
      </p>
      <div aria-live="polite" className="flex flex-col gap-2">
        {isRunning && <p>Trying teams…</p>}
        {state.status === "failed" && (
          <p className="text-destructive">The search failed: {state.message}</p>
        )}
        {state.status === "done" && (
          <Results
            battle={battle}
            onUse={(slots) => {
              onChange((current) => ({ ...current, slots }));
            }}
            picks={picks}
            result={state.result}
          />
        )}
      </div>
    </section>
  );
};
