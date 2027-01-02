import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { reviewInventory } from "@hoh-tools/equipment/review";
import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Alert, AlertTitle } from "@hoh-tools/ui/components/alert";
import { PageHeader } from "@hoh-tools/ui/components/page-header";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hoh-tools/ui/components/tabs";
import { useServerChoice } from "@hoh-tools/ui/hooks/use-server-choice";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import { MODES, NoData, Segmented } from "./controls.tsx";
import { EquipStatus } from "./equip-controls.tsx";
import type { GameActions } from "./game-actions.ts";
import { GameNotice } from "./game-notice.tsx";
import { HeroesPanel } from "./heroes-panel.tsx";
import { InventoryPanel } from "./inventory-panel.tsx";
import { LevellingPanel } from "./levelling-panel.tsx";
import { sellBlocker } from "./sell-model.ts";
import { SellPanel } from "./sell-panel.tsx";
import type { Selling } from "./sell-panel.tsx";
import { readTimes, ServerStatus } from "./server-status.tsx";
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
      <Alert variant="destructive">
        <AlertTitle>{lockError}</AlertTitle>
      </Alert>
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
  const [view, setView] = useState<View>("heroes");
  const [mode, setMode] = useState<StatMode>("current");
  const [heroId, setHeroId] = useState<string | null>(null);

  /** The server whose game tab is behind after an action from here. */
  const [changedServer, setChangedServer] = useState<string | null>(null);

  const { choose, server, servers } = useServerChoice(readTimes(snapshots));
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
        <>
          <PageHeader title="Equipment advisor" />
          <NoData />
        </>
      ) : (
        <>
          <PageHeader
            actions={
              <>
                <span className="text-muted-foreground">Score gear</span>
                <Segmented
                  label="Scoring"
                  onChange={setMode}
                  options={MODES}
                  value={mode}
                />
              </>
            }
            title="Equipment advisor"
          >
            <ServerStatus
              disabled={isEquipping}
              onChange={(next) => {
                choose(next);
                setHeroId(null);
              }}
              server={server}
              servers={servers}
              updatedAt={snapshot.updatedAt}
            >
              {items.length} items · {heroes.length} heroes
            </ServerStatus>
          </PageHeader>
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
          <Tabs
            className="gap-3"
            onValueChange={(next: View) => {
              setView(next);
              setHeroId(null);
            }}
            value={view}
          >
            <TabsList className="no-scrollbar max-w-full justify-start overflow-x-auto">
              {VIEWS.map(({ id, label }) => (
                <TabsTrigger className="flex-none" key={id} value={id}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent className="text-xs" value="heroes">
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
            </TabsContent>
            <TabsContent className="text-xs" value="inventory">
              <InventoryPanel
                locks={locks}
                mode={mode}
                reviews={review.items}
              />
            </TabsContent>
            <TabsContent className="text-xs" value="sell">
              <SellPanel
                key={server}
                locks={locks}
                mode={mode}
                review={review}
                selling={selling}
              />
            </TabsContent>
            <TabsContent className="text-xs" value="levelling">
              <LevellingPanel
                heroes={heroes}
                key={server}
                locks={locks}
                review={review}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
      {footer}
    </div>
  );
};
