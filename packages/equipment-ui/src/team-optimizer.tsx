import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import { Button } from "@hoh-tools/ui/components/button";
import { PageHeader } from "@hoh-tools/ui/components/page-header";
import { useServerChoice } from "@hoh-tools/ui/hooks/use-server-choice";
import { Eraser } from "lucide-react";
import { useMemo, useState } from "react";

import { BattlePicker } from "./battle-picker.tsx";
import { MODES, NoData, Segmented } from "./controls.tsx";
import { EncounterSummary } from "./encounter-summary.tsx";
import { EquipStatus } from "./equip-controls.tsx";
import type { GameActions } from "./game-actions.ts";
import { GameNotice } from "./game-notice.tsx";
import { LaneSlots } from "./lane-slots.tsx";
import { TakingOption, TuningToggles } from "./optimizer-options.tsx";
import { readTimes, ServerStatus } from "./server-status.tsx";
import { TeamFinder } from "./team-finder.tsx";
import {
  pickableHeroes,
  planTeam,
  setSlot,
  setupBattle,
  tunedMembers,
  validPicks,
  withSuggested,
} from "./team-model.ts";
import type { SlotPick } from "./team-model.ts";
import { TeamResults } from "./team-results.tsx";
import { useEquipRun } from "./use-equip-run.ts";
import { useTeamSetup } from "./use-team-setup.ts";

/** Without `actions`, the recommended gear can be looked at but not equipped. */
export const TeamOptimizer = ({
  actions,
  snapshots,
}: {
  actions?: GameActions;
  snapshots: Readonly<Record<string, EquipmentSnapshot>>;
}) => {
  const { choose, server, servers } = useServerChoice(readTimes(snapshots));
  const snapshot = server === null ? undefined : snapshots[server];
  const [setup, update] = useTeamSetup(server);
  /** The server whose game tab is behind after equipping from here. */
  const [changedServer, setChangedServer] = useState<string | null>(null);
  const equipRun = useEquipRun({
    actions,
    onChanged: setChangedServer,
    server,
  });
  const isEquipping = equipRun.state.status === "running";

  const { heroes, items } = useMemo(
    (): { heroes: OwnedHero[]; items: OwnedItem[] } => ({
      heroes: Object.values(snapshot?.heroes ?? {}),
      items: Object.values(snapshot?.items ?? {}),
    }),
    [snapshot]
  );
  const pickable = useMemo(() => pickableHeroes(heroes), [heroes]);
  const owned = useMemo(
    () => new Set(pickable.map((hero) => hero.id)),
    [pickable]
  );
  const battle = setupBattle(setup);
  const picks = useMemo(
    () =>
      battle === undefined
        ? new Map<number, SlotPick>()
        : validPicks(battle, setup, owned),
    [battle, owned, setup]
  );
  const members = useMemo(
    () => (battle === undefined ? [] : tunedMembers(battle, setup, heroes)),
    [battle, heroes, setup]
  );
  const plan = useMemo(
    () => (members.length === 0 ? null : planTeam(members, items, setup)),
    [items, members, setup]
  );
  const suggested =
    battle === undefined ? {} : withSuggested(battle, setup, owned);
  const canSuggest = Object.keys(suggested).length > picks.size;

  if (snapshot === undefined) {
    return (
      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
        <PageHeader title="Team optimizer" />
        <NoData />
      </div>
    );
  }

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      <PageHeader
        actions={
          <>
            <span className="text-muted-foreground">Score gear</span>
            <Segmented
              label="Scoring"
              onChange={(mode) => {
                update((current) => ({ ...current, mode }));
              }}
              options={MODES}
              value={setup.mode}
            />
          </>
        }
        title="Team optimizer"
      >
        <ServerStatus
          disabled={isEquipping}
          onChange={choose}
          server={server}
          servers={servers}
          updatedAt={snapshot.updatedAt}
        >
          {items.length} items · {pickable.length} heroes
        </ServerStatus>
      </PageHeader>
      <BattlePicker
        difficulty={setup.difficulty}
        onDifficultyChange={(difficulty) => {
          update((current) => ({ ...current, difficulty }));
        }}
        onStageChange={(stageId) => {
          update((current) => ({ ...current, stageId }));
        }}
        stageId={setup.stageId}
      />
      {battle === undefined ? (
        <p className="text-muted-foreground">
          Pick a battle to place your heroes: campaign, historic battles, Tesla
          Storm, dungeons or Treasure Hunt.
        </p>
      ) : (
        <>
          <EncounterSummary
            battle={battle}
            suggesting={{
              canSuggest,
              onUse: () => {
                update((current) => ({ ...current, slots: suggested }));
              },
            }}
          />
          <TeamFinder
            battle={battle}
            heroes={pickable}
            items={items}
            onChange={update}
            picks={picks}
            setup={setup}
          />
          <LaneSlots
            battle={battle}
            heroes={pickable}
            members={members}
            onChange={(slotId, pick) => {
              update((current) => setSlot(current, slotId, pick));
            }}
            onStatPrioritiesChange={(change) => {
              update((current) => ({
                ...current,
                statPriorities: change(current.statPriorities),
              }));
            }}
            picks={picks}
            statPriorities={setup.statPriorities}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <TakingOption
                checked={setup.allowTaking}
                label="Take items worn by heroes outside the team"
                onChange={(allowTaking) => {
                  update((current) => ({ ...current, allowTaking }));
                }}
              />
              <TuningToggles
                disabled={setup.disabled}
                onChange={(disabled) => {
                  update((current) => ({ ...current, disabled }));
                }}
              />
            </div>
            <Button
              disabled={picks.size === 0}
              onClick={() => {
                update((current) => ({ ...current, slots: {} }));
              }}
              size="sm"
              variant="ghost"
            >
              <Eraser aria-hidden data-icon="inline-start" />
              Clear team
            </Button>
          </div>
          {actions !== undefined && server !== null && (
            <>
              <EquipStatus
                onStop={() => {
                  equipRun.stop();
                }}
                state={equipRun.state}
              />
              {changedServer === server && !isEquipping && (
                <GameNotice
                  onReload={() => {
                    setChangedServer(null);
                    void actions.reloadGame(server);
                  }}
                />
              )}
            </>
          )}
          {plan === null ? (
            <p className="text-muted-foreground">
              Place at least one hero to see the team&apos;s best gear.
            </p>
          ) : (
            <TeamResults
              disabled={new Set(setup.disabled)}
              equipping={
                actions === undefined
                  ? null
                  : { isBusy: isEquipping, onEquip: equipRun.start }
              }
              items={items}
              members={members}
              mode={setup.mode}
              plan={plan}
              statPriorities={setup.statPriorities}
              twoLanes={battle.lanes.length > 1}
            />
          )}
        </>
      )}
    </div>
  );
};
