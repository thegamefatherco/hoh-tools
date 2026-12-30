import { rarityName } from "@hoh-tools/equipment/data";
import type { ItemReview } from "@hoh-tools/equipment/review";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hoh-tools/ui/components/dialog";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { VirtualList } from "@hoh-tools/ui/components/virtual-list";
import { useState } from "react";

import { errorText } from "./game-actions.ts";
import { HoldButton } from "./hold-button.tsx";
import { Embers } from "./icons.tsx";
import { ItemName } from "./item-card.tsx";
import { stillSellable, summarizeSale } from "./sell-model.ts";

/** About the height of a row, before it is measured. */
const ROW_HEIGHT = 27;

const itemIdOf = (review: ItemReview): string => review.item.id;

const plural = (count: number): string => (count === 1 ? "item" : "items");

const cautions = (legendary: number, levelled: number): string =>
  [
    ...(legendary > 0 ? [`${legendary} Legendary`] : []),
    ...(levelled > 0 ? [`${levelled} above level 1`] : []),
  ].join(" and ");

/** Every item about to be sold, behind a button that has to be held. */
export const SellDialog = ({
  candidates,
  chosen,
  onClose,
  onSell,
}: {
  /** Today's sell candidates: chosen items that stopped being one are left out. */
  candidates: readonly ItemReview[];
  chosen: ReadonlySet<string>;
  onClose: () => void;
  onSell: (reviews: readonly ItemReview[]) => Promise<void>;
}) => {
  const [isSelling, setIsSelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reviews = stillSellable(chosen, candidates);
  const dropped = chosen.size - reviews.length;
  const { embers, legendary, levelled } = summarizeSale(reviews);
  const caution = cautions(legendary, levelled);

  const sell = async (): Promise<void> => {
    setError(null);
    setIsSelling(true);
    try {
      await onSell(reviews);
    } catch (error_) {
      setError(errorText(error_));
      setIsSelling(false);
    }
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!(open || isSelling)) {
          onClose();
        }
      }}
      open
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Sell {reviews.length} {plural(reviews.length)}?
          </DialogTitle>
          <DialogDescription>
            This happens in the game and can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-2">
          {caution !== "" && (
            <p className="text-amber-700 dark:text-amber-400">
              Check twice: this includes {caution}.
            </p>
          )}
          {dropped > 0 && !isSelling && (
            <p role="status">
              {dropped} {plural(dropped)} left out: locked, worn, sold or no
              longer a sell candidate.
            </p>
          )}
          <ScrollArea className="border-border border">
            <VirtualList
              aria-label="Items to sell"
              estimateRowHeight={ROW_HEIGHT}
              getKey={itemIdOf}
              itemClassName="border-border flex items-baseline gap-2 border-b px-2 py-1 pr-3 last:border-b-0"
              items={reviews}
              renderItem={({ item, sellEmbers }) => (
                <>
                  <ItemName className="min-w-0 truncate" item={item} />
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    {rarityName(item.rarity)} · Lv {item.level}
                  </span>
                  <span className="ml-auto shrink-0">
                    <Embers embers={sellEmbers} />
                  </span>
                </>
              )}
            />
          </ScrollArea>
          <p className="flex justify-between font-medium">
            <span>You get</span>
            <Embers embers={embers} />
          </p>
          {error !== null && (
            <p className="text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <DialogClose
            render={<Button disabled={isSelling} variant="outline" />}
          >
            Cancel
          </DialogClose>
          <HoldButton
            disabled={isSelling || reviews.length === 0}
            // A changed list has to be held again from the start.
            key={reviews.map(({ item }) => item.id).join(",")}
            onHold={() => {
              void sell();
            }}
          >
            {isSelling ? "Selling…" : `Hold to sell ${reviews.length}`}
          </HoldButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
