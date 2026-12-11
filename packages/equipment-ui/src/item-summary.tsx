import {
  attributeById,
  attributeName,
  heroName,
  itemName,
  maxLevel,
  rarityName,
} from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import { mainValue, subValue } from "@hoh-tools/equipment/stats";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { cn } from "@hoh-tools/ui/lib/utils";

import { formatStat } from "./format.ts";

const RARITY_CLASS: Readonly<Record<number, string>> = {
  2: "text-emerald-700 dark:text-emerald-400",
  3: "text-sky-700 dark:text-sky-400",
  4: "text-violet-700 dark:text-violet-400",
  5: "text-amber-700 dark:text-amber-400",
};

export const rarityClass = (rarity: number): string =>
  RARITY_CLASS[rarity] ?? "";

const attributeValue = (attr: string, value: number): string => {
  const attribute = attributeById(attr);
  return attribute === undefined
    ? String(value)
    : formatStat(attribute.stat, attribute.calc, value);
};

/** "Adventurer's Fedora", coloured by rarity. */
export const ItemName = ({
  className,
  item,
}: {
  className?: string;
  item: OwnedItem;
}) => (
  <span
    className={cn("font-medium", rarityClass(item.rarity), className)}
    title={rarityName(item.rarity)}
  >
    {itemName(item.set, item.slot)}
  </span>
);

/** Name, level, owner, main stat and sub stats of one item, in a few compact lines. */
export const ItemSummary = ({
  item,
  mode,
  showOwner = true,
}: {
  item: OwnedItem;
  mode: StatMode;
  showOwner?: boolean;
}) => (
  <div className="flex min-w-0 flex-col gap-0.5">
    <div className="flex items-baseline gap-2">
      <ItemName className="min-w-0 truncate" item={item} />
      <span className="text-muted-foreground shrink-0 tabular-nums">
        Lv {item.level}/{maxLevel(item.rarity)}
      </span>
      {showOwner && item.heroId !== null && (
        <span className="text-muted-foreground ml-auto shrink-0 truncate">
          on {heroName(item.heroId)}
        </span>
      )}
    </div>
    <div className="text-muted-foreground flex flex-wrap gap-x-3">
      <span className="text-foreground">
        {attributeName(item.main)}{" "}
        {attributeValue(item.main, mainValue(item, mode))}
      </span>
      {item.subs.map((sub) => (
        <span
          className={cn(!sub.unlocked && "opacity-60")}
          key={`${sub.attr}-${sub.unlockAt}`}
        >
          {attributeName(sub.attr)}{" "}
          {sub.unlocked || mode === "potential"
            ? attributeValue(sub.attr, subValue(sub, mode))
            : `at Lv ${sub.unlockAt}`}
        </span>
      ))}
    </div>
  </div>
);
