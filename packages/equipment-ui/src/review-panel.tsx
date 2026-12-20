import { heroName, itemName } from "@hoh-tools/equipment/data";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Progress } from "@hoh-tools/ui/components/progress";
import type { ReactNode } from "react";
import { useState } from "react";

import { formatEmbers, formatFit } from "./format.ts";
import { Embers } from "./icons.tsx";
import { ItemCard } from "./item-card.tsx";
import { LockButton } from "./lock-button.tsx";
import { SellDialog } from "./sell-dialog.tsx";
import { sellCandidates, stillSellable, summarizeSale } from "./sell-model.ts";
import type { LockToggles } from "./use-lock-toggles.ts";

const PERCENT = 100;
const PAGE_SIZE = 30;

const Section = ({
  children,
  count,
  description,
  title,
}: {
  children: ReactNode;
  count: number;
  description: string;
  title: string;
}) => (
  <section aria-label={title} className="flex min-w-0 flex-col gap-2">
    <header className="flex flex-col gap-0.5">
      <h3 className="text-sm font-semibold">
        {title}{" "}
        <span className="text-muted-foreground tabular-nums">({count})</span>
      </h3>
      <p className="text-muted-foreground">{description}</p>
    </header>
    {children}
  </section>
);

const ItemList = ({
  detail,
  headerAction,
  mode,
  reviews,
}: {
  detail: (review: ItemReview) => ReactNode;
  headerAction: (review: ItemReview) => ReactNode;
  mode: StatMode;
  reviews: readonly ItemReview[];
}) => {
  const [shown, setShown] = useState(PAGE_SIZE);
  return (
    <>
      <ul className="grid gap-2 @7xl:grid-cols-2">
        {reviews.slice(0, shown).map((review) => (
          <li className="flex" key={review.item.id}>
            <ItemCard
              className="flex-1"
              headerAction={headerAction(review)}
              item={review.item}
              mode={mode}
            >
              {detail(review)}
            </ItemCard>
          </li>
        ))}
      </ul>
      {reviews.length > shown && (
        <Button
          onClick={() => {
            setShown((count) => count + PAGE_SIZE);
          }}
          size="sm"
          variant="outline"
        >
          Show {Math.min(PAGE_SIZE, reviews.length - shown)} more of{" "}
          {reviews.length - shown}
        </Button>
      )}
    </>
  );
};

const SellDetail = ({ review }: { review: ItemReview }) => (
  <>
    <Embers embers={review.sellEmbers} />
    {review.bestHeroId !== null && (
      <span className="min-w-0 truncate">
        At best {formatFit(review.fit)} for {heroName(review.bestHeroId)}
      </span>
    )}
  </>
);

const LevellingDetail = ({ review }: { review: ItemReview }) =>
  review.worthLevelling === null ? null : (
    <span className="min-w-0 truncate">
      {heroName(review.worthLevelling.heroId)}:{" "}
      {formatFit(review.worthLevelling.currentFit)} now →{" "}
      {formatFit(review.worthLevelling.potentialFit)} at max
    </span>
  );

const levellingGain = (review: ItemReview): number =>
  (review.worthLevelling?.potentialFit ?? 0) -
  (review.worthLevelling?.currentFit ?? 0);

/** Selling from the review, when the game can be told. */
export interface Selling {
  /** Why nothing can be sold right now. */
  blocker: string | null;
  onSell: (reviews: readonly ItemReview[]) => Promise<void>;
}

const NOTHING: ReadonlySet<string> = new Set();

const SellBar = ({
  onClear,
  onReview,
  onSelectAll,
  selected,
  total,
}: {
  onClear: () => void;
  onReview: () => void;
  onSelectAll: () => void;
  selected: readonly ItemReview[];
  total: number;
}) => (
  <div className="bg-background/95 border-border sticky top-11 z-10 flex flex-wrap items-center gap-2 border p-2 backdrop-blur">
    <span className="flex items-center gap-2 tabular-nums" role="status">
      {selected.length} selected
      {selected.length > 0 && (
        <Embers embers={summarizeSale(selected).embers} />
      )}
    </span>
    <Button
      className="ml-auto"
      disabled={selected.length === total}
      onClick={onSelectAll}
      size="sm"
      variant="ghost"
    >
      Select all {total}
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

const SellSection = ({
  candidates,
  locks,
  mode,
  selling,
}: {
  candidates: readonly ItemReview[];
  locks: LockToggles | null;
  mode: StatMode;
  selling: Selling | null;
}) => {
  const [chosen, setChosen] = useState(NOTHING);
  /** The items under review in the dialog; null while it is closed. */
  const [reviewed, setReviewed] = useState<ReadonlySet<string> | null>(null);
  const canSell =
    selling !== null && selling.blocker === null && candidates.length > 0;
  const selected = stillSellable(chosen, candidates);

  const choose = (itemId: string, isChosen: boolean): void => {
    setChosen((current) => {
      const next = new Set(current);
      if (isChosen) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  };

  return (
    <Section
      count={candidates.length}
      description={`Not in any hero's top builds or best pieces for their slot, even levelled to max, and not locked. Selling all returns ${formatEmbers(summarizeSale(candidates).embers)} embers.`}
      title="Sell candidates"
    >
      {selling !== null && selling.blocker !== null && (
        <p className="text-amber-700 dark:text-amber-400">{selling.blocker}</p>
      )}
      {canSell && (
        <SellBar
          onClear={() => {
            setChosen(NOTHING);
          }}
          onReview={() => {
            setReviewed(new Set(selected.map(({ item }) => item.id)));
          }}
          onSelectAll={() => {
            setChosen(new Set(candidates.map(({ item }) => item.id)));
          }}
          selected={selected}
          total={candidates.length}
        />
      )}
      <ItemList
        detail={(review) => <SellDetail review={review} />}
        headerAction={({ item }) =>
          locks === null && !canSell ? undefined : (
            <span className="flex items-center gap-1.5">
              {locks !== null && <LockButton item={item} locks={locks} />}
              {canSell && (
                <Checkbox
                  aria-label={`Select ${itemName(item.set, item.slot)} to sell`}
                  checked={chosen.has(item.id)}
                  onCheckedChange={(checked) => {
                    choose(item.id, checked);
                  }}
                />
              )}
            </span>
          )
        }
        mode={mode}
        reviews={candidates}
      />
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
    </Section>
  );
};

/** Inventory space, what to sell and what to level up; side by side on wide screens. */
export const ReviewPanel = ({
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
  const levelling = review.items
    .filter((item) => item.worthLevelling !== null)
    .toSorted((left, right) => levellingGain(right) - levellingGain(left));

  return (
    <div className="flex flex-col gap-4">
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
      <div className="grid gap-4 @4xl:grid-cols-2 @4xl:items-start">
        <SellSection
          candidates={sellCandidates(review)}
          locks={locks}
          mode={mode}
          selling={selling}
        />
        <Section
          count={levelling.length}
          description="Levelled to max, these would beat what their best hero wears now."
          title="Worth levelling"
        >
          <ItemList
            detail={(item) => <LevellingDetail review={item} />}
            headerAction={({ item }) =>
              locks === null ? undefined : (
                <LockButton item={item} locks={locks} />
              )
            }
            mode="potential"
            reviews={levelling}
          />
        </Section>
      </div>
    </div>
  );
};
