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
import { timeAgo } from "./format.ts";
import { HeroesPanel } from "./heroes-panel.tsx";
import { InventoryPanel } from "./inventory-panel.tsx";
import { ReviewPanel } from "./review-panel.tsx";

type View = "heroes" | "inventory" | "review";

const VIEWS: readonly { id: View; label: string }[] = [
  { id: "heroes", label: "Heroes" },
  { id: "inventory", label: "Inventory" },
  { id: "review", label: "Review" },
];

/**
 * Lists the player's equipment and heroes as read from the game, recommends each hero's best
 * full builds (set bonuses included, any item even if another hero wears it) and flags what to
 * sell or level. `footer` holds host-specific extras (the extension's call recorder).
 */
export const EquipmentAdvisor = ({
  footer,
  snapshots,
}: {
  footer?: ReactNode;
  snapshots: Readonly<Record<string, EquipmentSnapshot>>;
}) => {
  const [chosenServer, setChosenServer] = useState<string | null>(null);
  const [view, setView] = useState<View>("heroes");
  const [mode, setMode] = useState<StatMode>("current");
  const [heroId, setHeroId] = useState<string | null>(null);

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
  const review = useMemo(
    () => reviewInventory(items, heroes, { mode }),
    [heroes, items, mode]
  );

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      {snapshot === undefined ? (
        <NoData />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {servers.length > 1 && server !== null && (
              <NativeSelect
                aria-label="Server"
                onChange={(event) => {
                  setChosenServer(event.target.value);
                  setHeroId(null);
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
              {items.length} items · {heroes.length} heroes
            </span>
            <span className="text-muted-foreground">
              Updated {timeAgo(snapshot.updatedAt)}
            </span>
          </div>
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
          {view === "heroes" && (
            <HeroesPanel
              builds={review.builds}
              heroes={heroes}
              items={items}
              mode={mode}
              onSelect={setHeroId}
              selectedId={heroId}
            />
          )}
          {view === "inventory" && (
            <InventoryPanel mode={mode} reviews={review.items} />
          )}
          {view === "review" && <ReviewPanel mode={mode} review={review} />}
        </>
      )}
      {footer}
    </div>
  );
};
