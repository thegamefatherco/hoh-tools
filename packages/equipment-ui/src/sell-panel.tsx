import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Alert, AlertTitle } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { Progress } from "@hoh-tools/ui/components/progress";
import { TriangleAlert } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { Ref } from "react";

import { formatAmount, formatFit } from "./format.ts";
import { plannedHeroName } from "./hero-plans.ts";
import { Embers } from "./icons.tsx";
import { SELL_TABLE } from "./item-columns.tsx";
import {
  ItemsHeader,
  ItemTable,
  ItemToolbar,
  useItemTable,
} from "./item-table.tsx";
import { SellDialog } from "./sell-dialog.tsx";
import {
  countHidden,
  sellCandidates,
  stillSellable,
  summarizeSale,
  withChosen,
} from "./sell-model.ts";
import { useHeight } from "./use-height.ts";
import type { LockToggles } from "./use-lock-toggles.ts";

const PERCENT = 100;

/** Selling items, when the game can be told. */
export interface Selling {
  /** Why nothing can be sold right now. */
  blocker: string | null;
  onSell: (reviews: readonly ItemReview[]) => Promise<void>;
}

const NOTHING: ReadonlySet<string> = new Set();

const InventorySpace = ({ review }: { review: InventoryReview }) => (
  <div className="flex flex-col gap-1.5">
    <p className="flex justify-between">
      <span>Inventory space</span>
      <span className="text-muted-foreground tabular-nums">
        {review.count} / {review.cap}
      </span>
    </p>
    <Progress
      aria-label="Inventory space"
      value={Math.min(PERCENT, (review.count / review.cap) * PERCENT)}
    />
  </div>
);

const SellFooter = ({ review }: { review: ItemReview }) => (
  <>
    <Embers embers={review.sellEmbers} />
    {review.bestHeroId !== null && (
      <>
        <span className="min-w-0 truncate">
          {plannedHeroName(review.bestHeroId, review.bestHeroPlan)}:{" "}
          {formatFit(review.fit)} at max
        </span>
        <span
          className="tabular-nums"
          title="Items you own for the same slot that suit this hero better, all levelled to max"
        >
          {review.betterOwned} better owned
        </span>
      </>
    )}
  </>
);

const SellBar = ({
  onClear,
  onReview,
  onSelectShown,
  ref,
  selected,
  visible,
}: {
  onClear: () => void;
  onReview: () => void;
  onSelectShown: () => void;
  ref: Ref<HTMLDivElement>;
  selected: readonly ItemReview[];
  visible: readonly ItemReview[];
}) => {
  const hidden = countHidden(selected, visible);
  return (
    <div
      className="bg-background border-border sticky top-0 z-20 flex flex-wrap items-center gap-2 border p-2"
      ref={ref}
    >
      <span
        className="flex flex-wrap items-center gap-x-2 tabular-nums"
        role="status"
      >
        {selected.length} selected
        {hidden > 0 && (
          <span className="text-warning">· {hidden} hidden by filters</span>
        )}
        {selected.length > 0 && (
          <Embers embers={summarizeSale(selected).embers} />
        )}
      </span>
      <Button
        className="ml-auto"
        disabled={selected.length - hidden === visible.length}
        onClick={onSelectShown}
        size="sm"
        variant="ghost"
      >
        Select all {visible.length}
      </Button>
      <Button
        disabled={selected.length === 0}
        onClick={onClear}
        size="sm"
        variant="ghost"
      >
        Clear
      </Button>
      <Button
        disabled={selected.length === 0}
        onClick={onReview}
        size="sm"
        variant="destructive"
      >
        Sell…
      </Button>
    </div>
  );
};

/** Items no hero needs, to pick from and sell. */
export const SellPanel = ({
  locks,
  mode,
  review,
  selling,
}: {
  locks: LockToggles | null;
  mode: StatMode;
  review: InventoryReview;
  selling: Selling | null;
}) => {
  /** Kept when a filter hides an item, so a selection can be put together from several filters. */
  const [chosen, setChosen] = useState(NOTHING);
  /** The items under review in the dialog; null while it is closed. */
  const [reviewed, setReviewed] = useState<ReadonlySet<string> | null>(null);

  const candidates = useMemo(() => sellCandidates(review), [review]);
  const { list, ref } = useItemTable(SELL_TABLE, candidates);
  const { rows } = list.table.getFilteredRowModel();
  const visible = useMemo(() => rows.map(({ original }) => original), [rows]);
  const selected = useMemo(
    () => stillSellable(chosen, candidates),
    [candidates, chosen]
  );
  const canSell =
    selling !== null && selling.blocker === null && candidates.length > 0;

  const choose = useCallback((itemId: string, isChosen: boolean): void => {
    setChosen((current) => {
      const next = new Set(current);
      if (isChosen) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  }, []);
  const selection = useMemo(
    () => (canSell ? { chosen, onChoose: choose } : null),
    [canSell, choose, chosen]
  );
  const { height: barHeight, ref: barRef } = useHeight();

  return (
    <div className="flex flex-col gap-4">
      <InventorySpace review={review} />
      <section
        aria-label="Sell candidates"
        className="flex min-w-0 flex-col gap-2"
        ref={ref}
      >
        <ItemsHeader
          description={`Not worn, not locked, and not in the top builds or best pieces of any hero in use or for later, even levelled to max. Selling all returns ${formatAmount(summarizeSale(candidates).embers)} embers.`}
          title="Sell candidates"
        />
        <ItemToolbar list={list} />
        {selling !== null && selling.blocker !== null && (
          <Alert role="status">
            <TriangleAlert aria-hidden className="text-warning" />
            <AlertTitle>{selling.blocker}</AlertTitle>
          </Alert>
        )}
        {canSell && (
          <SellBar
            onClear={() => {
              setChosen(NOTHING);
            }}
            onReview={() => {
              setReviewed(new Set(selected.map(({ item }) => item.id)));
            }}
            onSelectShown={() => {
              setChosen((current) => withChosen(current, visible));
            }}
            ref={barRef}
            selected={selected}
            visible={visible}
          />
        )}
        <ItemTable
          emptyText="Nothing to sell: every item is worth keeping."
          footer={(item) => <SellFooter review={item} />}
          headerTop={barHeight}
          label="Sell candidates"
          list={list}
          locks={locks}
          mode={mode}
          selection={selection}
          total={candidates.length}
        />
      </section>
      {canSell && reviewed !== null && (
        <SellDialog
          candidates={candidates}
          chosen={reviewed}
          onClose={() => {
            setReviewed(null);
          }}
          onSell={async (reviews) => {
            await selling.onSell(reviews);
            setReviewed(null);
            setChosen(NOTHING);
          }}
        />
      )}
    </div>
  );
};
