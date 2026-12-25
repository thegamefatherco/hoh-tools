import { FACTOR_IDS, FACTOR_NAMES } from "@hoh-tools/battles/tuning";
import type { FactorId } from "@hoh-tools/battles/tuning";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Label } from "@hoh-tools/ui/components/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { Toggle } from "@hoh-tools/ui/components/toggle";
import { Eraser } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { BattlePicker } from "./battle-picker.tsx";
import { latestServer, MODES, NoData, Segmented } from "./controls.tsx";
import { EncounterSummary } from "./encounter-summary.tsx";
import { EquipStatus } from "./equip-controls.tsx";
import { timeAgo } from "./format.ts";
import type { GameActions } from "./game-actions.ts";
import { GameNotice } from "./game-notice.tsx";
import { LaneSlots } from "./lane-slots.tsx";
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
import type { SlotPick, TeamSetup } from "./team-model.ts";
import { TeamResults } from "./team-results.tsx";
import { useEquipRun } from "./use-equip-run.ts";
import { handedOverServer, useTeamSetup } from "./use-team-setup.ts";

const FACTOR_HINTS: Readonly<Record<FactorId, string>> = {
  color:
    "Colour advantage: more offence when you hit harder, more survival when you get hit harder",
  objective:
    "Timed battles favour offence; battles lost by a gate or ally favour survival less",
  targets:
    "Many enemies favour AoE damage, bosses and lone enemies favour single-target damage",
  waves: "Health carries over between waves; starting focus only helps once",
  weakness: "Enemy weaknesses to Burn, Poison or Bleed favour damage-over-time",
};

const OptionsBar = ({
  onChange,
  setup,
}: {
  onChange: (update: (setup: TeamSetup) => TeamSetup) => void;
  setup: TeamSetup;
}) => {
  const takingId = useId();
  const disabled = new Set(setup.disabled);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="flex items-center gap-2">
        <Checkbox
          checked={setup.allowTaking}
          id={takingId}
          onCheckedChange={(checked) => {
            onChange((current) => ({ ...current, allowTaking: checked }));
          }}
        />
        <Label htmlFor={takingId}>
          Take items worn by heroes outside the team
        </Label>
      </span>
      <div
        aria-label="Encounter tuning"
        className="flex flex-wrap items-center gap-1"
        role="group"
      >
        <span className="text-muted-foreground">Tuning:</span>
        {FACTOR_IDS.map((id) => (
          <Toggle
            className="data-pressed:border-primary data-pressed:bg-primary/15"
            key={id}
            onPressedChange={(pressed) => {
              onChange((current) => ({
                ...current,
                disabled: pressed
                  ? current.disabled.filter((entry) => entry !== id)
                  : [...current.disabled, id],
              }));
            }}
            pressed={!disabled.has(id)}
            size="sm"
            title={FACTOR_HINTS[id]}
            variant="outline"
          >
            {FACTOR_NAMES[id]}
          </Toggle>
        ))}
      </div>
    </div>
  );
};

/** Without `actions`, the recommended gear can be looked at but not equipped. */
export const TeamOptimizer = ({
  actions,
  snapshots,
}: {
  actions?: GameActions;
  snapshots: Readonly<Record<string, EquipmentSnapshot>>;
}) => {
  const [chosenServer, setChosenServer] = useState(handedOverServer);
  const servers = Object.keys(snapshots).toSorted();
  const server =
    chosenServer !== null && Object.hasOwn(snapshots, chosenServer)
      ? chosenServer
      : latestServer(snapshots);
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
      <div className="mx-auto w-full max-w-[96rem] p-3 text-xs">
        <NoData />
      </div>
    );
  }

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {servers.length > 1 && server !== null && (
          <NativeSelect
            aria-label="Server"
            disabled={isEquipping}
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
          {items.length} items · {pickable.length} heroes
        </span>
        <span className="text-muted-foreground">
          Updated {timeAgo(snapshot.updatedAt)}
        </span>
        <span className="ml-auto">
          <Segmented
            label="Scoring"
            onChange={(mode) => {
              update((current) => ({ ...current, mode }));
            }}
            options={MODES}
            value={setup.mode}
          />
        </span>
      </div>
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
            canSuggest={canSuggest}
            onUseSuggested={() => {
              update((current) => ({ ...current, slots: suggested }));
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
            <OptionsBar onChange={update} setup={setup} />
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
