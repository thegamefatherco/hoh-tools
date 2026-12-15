import { HUNT_TIERS, huntTier } from "@hoh-tools/battles/data";
import type { HuntTier } from "@hoh-tools/battles/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import { Button } from "@hoh-tools/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { Progress } from "@hoh-tools/ui/components/progress";
import { Square, Wand2 } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { latestServer, NoData } from "./controls.tsx";
import { timeAgo } from "./format.ts";
import { huntBattles, isStarted, runningHunt, startAt } from "./hunt-model.ts";
import type { HuntBattle, StoredHunt } from "./hunt-model.ts";
import { HuntResults } from "./hunt-results.tsx";
import type { PlannedBattle } from "./hunt-search.ts";
import { DEFAULT_PRIORITY, pickableHeroes } from "./team-model.ts";
import { lastPlannedTier, useHuntPlanner } from "./use-hunt-planner.ts";
import type { PlannerState } from "./use-hunt-planner.ts";
import { handOverTeam } from "./use-team-setup.ts";

const STORAGE_PREFIX = "hoh-tools.hunt-tier.";
const PERCENT = 100;
/** The start option that follows the game. */
const FOLLOW = "follow";
const NO_HUNTS: readonly StoredHunt[] = [];

const loadTier = (server: string): HuntTier | undefined => {
  try {
    const raw = globalThis.localStorage?.getItem(`${STORAGE_PREFIX}${server}`);
    return raw === null || raw === undefined
      ? undefined
      : huntTier(Number(raw));
  } catch {
    // Storage blocked: fall back to the game's tier.
    return undefined;
  }
};

const saveTier = (server: string, tier: number): void => {
  try {
    globalThis.localStorage?.setItem(
      `${STORAGE_PREFIX}${server}`,
      String(tier)
    );
  } catch {
    // Storage full or blocked: the choice still holds for this session.
  }
};

/** The tier picked here, or of the plan still kept, else the one being played, else the last one picked. */
const useTier = (
  server: string,
  progress: StoredHunt | null
): [HuntTier, (tier: number) => void] => {
  const [chosen, setChosen] = useState(() => lastPlannedTier(server));
  const saved = useMemo(() => loadTier(server), [server]);
  const played = progress === null ? undefined : huntTier(progress.tier);
  return [
    chosen ?? played ?? saved ?? HUNT_TIERS[0],
    (tier) => {
      setChosen(huntTier(tier));
      saveTier(server, tier);
    },
  ];
};

const battleName = (battle: HuntBattle): string =>
  `Stage ${battle.stage + 1} · ${battle.encounter}`;

/** What starting where the game is means for the tier shown. */
const followText = (
  isFollowing: boolean,
  next: HuntBattle | undefined
): string => {
  if (!isFollowing) {
    return "The first battle";
  }
  return next === undefined ? "Cleared" : `Where you are: ${battleName(next)}`;
};

const exhaustionText = (tier: HuntTier): string =>
  `Exhaustion ${tier.exhaustion}`;

const Field = ({
  children,
  label,
}: {
  children: (id: string) => React.ReactNode;
  label: string;
}) => {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label className="text-muted-foreground" htmlFor={id}>
        {label}
      </label>
      {children(id)}
    </div>
  );
};

/** Follow the game, or start at a battle of the tier. */
const StartPicker = ({
  battles,
  from,
  isFollowing,
  next,
  onChange,
}: {
  battles: readonly HuntBattle[];
  from: number | null;
  /** Whether the tier shown is the one being played. */
  isFollowing: boolean;
  next: HuntBattle | undefined;
  onChange: (from: number | null) => void;
}) => (
  <Field label="Start at">
    {(id) => (
      <NativeSelect
        id={id}
        onChange={(event) => {
          const { value } = event.target;
          onChange(value === FOLLOW ? null : Number(value));
        }}
        size="sm"
        value={from ?? FOLLOW}
      >
        <NativeSelectOption value={FOLLOW}>
          {followText(isFollowing, next)}
        </NativeSelectOption>
        {battles.map((battle) => (
          <NativeSelectOption key={battle.index} value={battle.index}>
            {battleName(battle)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    )}
  </Field>
);

const Status = ({ state }: { state: PlannerState }) => {
  if (state.status === "failed") {
    return (
      <p className="text-destructive">The search failed: {state.message}</p>
    );
  }
  if (state.status !== "done") {
    return null;
  }
  const { emptySlots } = state.plan;
  return (
    <>
      {state.isStale && (
        <p>
          Your heroes, gear or progress changed since this plan. Plan again to
          take that into account.
        </p>
      )}
      <p className="text-muted-foreground">
        {state.isPartial
          ? "Stopped early: the best plan found until then."
          : "The best plan found. It is not proven to be the best one."}
      </p>
      {emptySlots > 0 && (
        <p className="text-amber-700 dark:text-amber-400">
          Too few heroes: {emptySlots} {emptySlots === 1 ? "slot" : "slots"}{" "}
          stay empty. Ambrosia lets an exhausted hero fill one.
        </p>
      )}
    </>
  );
};

const Planner = ({
  hunts,
  onOpenTeam,
  server,
  snapshot,
}: {
  hunts: readonly StoredHunt[];
  onOpenTeam: () => void;
  server: string;
  snapshot: EquipmentSnapshot;
}) => {
  const hunt = useMemo(() => runningHunt(hunts), [hunts]);
  const progress = hunt !== null && isStarted(hunt) ? hunt : null;

  const [shown, pickTier] = useTier(server, progress);
  const [from, setFrom] = useState<number | null>(null);

  const heroes = useMemo(
    () => pickableHeroes(Object.values(snapshot.heroes)),
    [snapshot.heroes]
  );
  const items = useMemo(
    (): OwnedItem[] => Object.values(snapshot.items),
    [snapshot.items]
  );
  const battles = useMemo(() => huntBattles(shown), [shown]);
  const start = useMemo(
    () => startAt(shown, progress, from),
    [from, progress, shown]
  );
  const isFollowing = progress !== null && progress.tier === shown.tier;
  const current = startAt(shown, progress, null).from;
  const isCleared = isFollowing && current >= battles.length;

  const {
    start: plan,
    state,
    stop,
  } = useHuntPlanner(server, shown, start, heroes, items);
  const isRunning = state.status === "running";
  const hasNothingLeft = start.from >= battles.length;

  const gear = (battle: PlannedBattle): void => {
    const slots = battle.battle.lanes.flatMap((lane) => lane.slots);
    handOverTeam(server, {
      slots: Object.fromEntries(
        battle.heroes.map(({ hero }, index) => [
          String(slots[index].id),
          { heroId: hero.id, priority: DEFAULT_PRIORITY },
        ])
      ),
      stageId: battle.battle.id,
    });
    onOpenTeam();
  };

  return (
    <>
      <section
        aria-label="Plan"
        className="border-border flex flex-col gap-2 border p-3"
      >
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Tier">
            {(id) => (
              <NativeSelect
                id={id}
                onChange={(event) => {
                  pickTier(Number(event.target.value));
                  setFrom(null);
                }}
                size="sm"
                value={shown.tier}
              >
                {HUNT_TIERS.map((entry) => (
                  <NativeSelectOption key={entry.tier} value={entry.tier}>
                    {entry.name} · {exhaustionText(entry)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>
          <StartPicker
            battles={battles}
            from={from}
            isFollowing={isFollowing}
            next={battles[current]}
            onChange={setFrom}
          />
          <Button
            disabled={heroes.length === 0 || hasNothingLeft}
            onClick={isRunning ? stop : plan}
            size="sm"
          >
            {isRunning ? (
              <Square aria-hidden data-icon="inline-start" />
            ) : (
              <Wand2 aria-hidden data-icon="inline-start" />
            )}
            {isRunning ? "Stop" : "Plan teams"}
          </Button>
        </div>
        <p className="text-muted-foreground tabular-nums">
          Recommended power {shown.recommendedPower.toLocaleString("en-US")}
          {isFollowing && hunt !== null && (
            <> · Progress read {timeAgo(hunt.readAt)}</>
          )}
        </p>
        {isCleared && from === null && (
          <p>
            You cleared this tier. Pick another one, or a battle to start at.
          </p>
        )}
        <p className="text-muted-foreground">
          Saves your strongest heroes and best colours for battles against enemy
          heroes. Estimated from the game&apos;s Treasure Hunt hero tiers,
          levels, colours and the gear your heroes wear now. It doesn&apos;t
          simulate battles, lost health or hero synergies.
        </p>
        {isRunning && (
          <Progress
            aria-label="Planning teams"
            value={Math.round(state.progress * PERCENT)}
          />
        )}
        <div aria-live="polite" className="flex flex-col gap-1">
          <Status state={state} />
        </div>
      </section>
      {state.status === "done" && (
        <HuntResults
          nextBattle={isFollowing ? current : 0}
          onGear={gear}
          plan={state.plan}
          tier={shown}
        />
      )}
    </>
  );
};

/**
 * Plans a team for every battle of a Treasure Hunt tier, so that exhausted heroes are never needed
 * and the battles against enemy heroes get the best ones.
 */
export const HuntPlanner = ({
  hunts,
  onOpenTeam,
  snapshots,
}: {
  /** The player's Treasure Hunts by server. */
  hunts: Readonly<Record<string, readonly StoredHunt[]>>;
  /** Shows the team optimizer, which opens on the team handed over. */
  onOpenTeam: () => void;
  snapshots: Readonly<Record<string, EquipmentSnapshot>>;
}) => {
  const [chosenServer, setChosenServer] = useState<string | null>(null);
  const servers = Object.keys(snapshots).toSorted();
  const server =
    chosenServer !== null && Object.hasOwn(snapshots, chosenServer)
      ? chosenServer
      : latestServer(snapshots);
  const snapshot = server === null ? undefined : snapshots[server];

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      {server === null || snapshot === undefined ? (
        <NoData />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {servers.length > 1 && (
              <NativeSelect
                aria-label="Server"
                onChange={(event) => {
                  setChosenServer(event.target.value);
                }}
                size="sm"
                value={server}
              >
                {servers.map((name) => (
                  <NativeSelectOption key={name} value={name}>
                    {name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <span className="tabular-nums">
              {Object.keys(snapshot.heroes).length} heroes
            </span>
            <span className="text-muted-foreground">
              Updated {timeAgo(snapshot.updatedAt)}
            </span>
          </div>
          <Planner
            hunts={hunts[server] ?? NO_HUNTS}
            key={server}
            onOpenTeam={onOpenTeam}
            server={server}
            snapshot={snapshot}
          />
        </>
      )}
    </div>
  );
};
