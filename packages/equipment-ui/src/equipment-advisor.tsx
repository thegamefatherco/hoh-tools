import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { reviewInventory } from "@hoh-tools/equipment/review";
import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import type { StatMode } from "@hoh-tools/equipment/stats";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import { latestServer, MODES, NoData, Segmented } from "./controls.tsx";
import { EquipStatus } from "./equip-controls.tsx";
import { timeAgo } from "./format.ts";
import type { GameActions } from "./game-actions.ts";
import { GameNotice } from "./game-notice.tsx";
import { HeroesPanel } from "./heroes-panel.tsx";
import { InventoryPanel } from "./inventory-panel.tsx";
import { LevellingPanel } from "./levelling-panel.tsx";
import { sellBlocker } from "./sell-model.ts";
import { SellPanel } from "./sell-panel.tsx";
import type { Selling } from "./sell-panel.tsx";
import { useEquipRun } from "./use-equip-run.ts";
import type { EquipRun } from "./use-equip-run.ts";
import { useHeroPlans } from "./use-hero-plans.ts";
import { useLockToggles } from "./use-lock-toggles.ts";

type View = "heroes" | "inventory" | "levelling" | "sell";

const VIEWS: readonly { id: View; label: string }[] = [
  { id: "heroes", label: "Heroes" },
  { id: "inventory", label: "Inventory" },
  { id: "sell", label: "Sell candidates" },
  { id: "levelling", label: "Worth levelling" },
];

/** Which server is shown, what was read from it and when. */
const ServerBar = ({
  disabled,
  heroCount,
  itemCount,
  onChange,
  server,
  servers,
  updatedAt,
}: {
  disabled: boolean;
  heroCount: number;
  itemCount: number;
  onChange: (server: string) => void;
  server: string | null;
  servers: readonly string[];
  updatedAt: number;
}) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    {servers.length > 1 && server !== null && (
      <NativeSelect
        aria-label="Server"
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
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
      {itemCount} items · {heroCount} heroes
    </span>
    <span className="text-muted-foreground">Updated {timeAgo(updatedAt)}</span>
  </div>
);

/** What came of the actions sent to the game. */
const ActionStatus = ({
  equipRun,
  lockError,
  onReload,
}: {
  equipRun: EquipRun;
  lockError: string | null;
  /** Null while the game tab shows everything done from here. */
  onReload: (() => void) | null;
}) => (
  <>
    <EquipStatus
      onStop={() => {
        equipRun.stop();
      }}
      state={equipRun.state}
    />
    {onReload !== null && equipRun.state.status !== "running" && (
      <GameNotice onReload={onReload} />
    )}
    {lockError !== null && (
      <p className="text-destructive" role="alert">
        {lockError}
      </p>
    )}
  </>
);

/**
 * `footer` holds host-specific extras (the extension's call recorder). Without `actions`, items
 * can be looked at but not sold, locked or equipped.
 */
export const EquipmentAdvisor = ({
  actions,
  footer,
  snapshots,
}: {
  actions?: GameActions;
  footer?: ReactNode;
  snapshots: Readonly<Record<string, EquipmentSnapshot>>;
}) => {
  const [chosenServer, setChosenServer] = useState<string | null>(null);
  const [view, setView] = useState<View>("heroes");
  const [mode, setMode] = useState<StatMode>("current");
  const [heroId, setHeroId] = useState<string | null>(null);

  /** The server whose game tab is behind after an action from here. */
  const [changedServer, setChangedServer] = useState<string | null>(null);

  const servers = Object.keys(snapshots).toSorted();
  const server =
    chosenServer !== null && Object.hasOwn(snapshots, chosenServer)
      ? chosenServer
      : latestServer(snapshots);
  const snapshot = server === null ? undefined : snapshots[server];

  const { heroes, items } = useMemo(
    (): { heroes: OwnedHero[]; items: OwnedItem[] } => ({
      heroes: Object.values(snapshot?.heroes ?? {}),
      items: Object.values(snapshot?.items ?? {}),
    }),
    [snapshot]
  );
  const [overrides, updateOverrides] = useHeroPlans(server);
  const review = useMemo(
    () =>
      reviewInventory(items, heroes, {
        locked: snapshot?.locked,
        mode,
        plans: overrides,
      }),
    [heroes, items, mode, overrides, snapshot?.locked]
  );
  const locks = useLockToggles({
    actions,
    locked: snapshot?.locked,
    onChanged: () => {
      setChangedServer(server);
    },
    server,
  });
  // Kept here, so that looking at another hero or tab doesn't end the run.
  const equipRun = useEquipRun({
    actions,
    onChanged: setChangedServer,
    server,
  });
  const isEquipping = equipRun.state.status === "running";
  const selling: Selling | null =
    actions === undefined || server === null
      ? null
      : {
          blocker: sellBlocker(review, snapshot?.locked),
          onSell: async (reviews) => {
            await actions.sell(
              server,
              reviews.map(({ item }) => item.id)
            );
            setChangedServer(server);
          },
        };

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      {snapshot === undefined ? (
        <NoData />
      ) : (
        <>
          <ServerBar
            disabled={isEquipping}
            heroCount={heroes.length}
            itemCount={items.length}
            onChange={(next) => {
              setChosenServer(next);
              setHeroId(null);
            }}
            server={server}
            servers={servers}
            updatedAt={snapshot.updatedAt}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              label="View"
              onChange={(next) => {
                setView(next);
                setHeroId(null);
              }}
              options={VIEWS}
              value={view}
            />
            <Segmented
              label="Scoring"
              onChange={setMode}
              options={MODES}
              value={mode}
            />
          </div>
          <ActionStatus
            equipRun={equipRun}
            lockError={locks?.error ?? null}
            onReload={
              actions === undefined ||
              server === null ||
              changedServer !== server
                ? null
                : () => {
                    setChangedServer(null);
                    void actions.reloadGame(server);
                  }
            }
          />
          {view === "heroes" && (
            <HeroesPanel
              builds={review.builds}
              equipping={
                actions === undefined
                  ? null
                  : { isBusy: isEquipping, onEquip: equipRun.start }
              }
              heroes={heroes}
              items={items}
              mode={mode}
              onPlansChange={updateOverrides}
              onSelect={setHeroId}
              overrides={overrides}
              plans={review.plans}
              selectedId={heroId}
              server={server}
            />
          )}
          {view === "inventory" && (
            <InventoryPanel locks={locks} mode={mode} reviews={review.items} />
          )}
          {view === "sell" && (
            <SellPanel
              key={server}
              locks={locks}
              mode={mode}
              review={review}
              selling={selling}
            />
          )}
          {view === "levelling" && (
            <LevellingPanel
              heroes={heroes}
              key={server}
              locks={locks}
              review={review}
            />
          )}
        </>
      )}
      {footer}
    </div>
  );
};
