import {
  attributeById,
  attributeName,
  heroName,
  itemName,
  rarityName,
  setName,
  slotName,
} from "@hoh-tools/equipment/data";
import type { OwnedItem, OwnedSub } from "@hoh-tools/equipment/model";
import { mainValue, subValue } from "@hoh-tools/equipment/stats";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { cn } from "@hoh-tools/ui/lib/utils";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";

import { formatStat } from "./format.ts";
import { AttributeIcon, ItemIcon, SetIcon } from "./icons.tsx";

const RARITY_TEXT: Readonly<Record<number, string>> = {
  2: "text-emerald-700 dark:text-emerald-400",
  3: "text-sky-700 dark:text-sky-400",
  4: "text-violet-700 dark:text-violet-400",
  5: "text-amber-700 dark:text-amber-400",
};

const RARITY_FRAME: Readonly<Record<number, string>> = {
  2: "border-emerald-600/70 bg-emerald-500/10",
  3: "border-sky-600/70 bg-sky-500/10",
  4: "border-violet-600/70 bg-violet-500/10",
  5: "border-amber-500/80 bg-amber-500/10",
};

/** Text colour of a rarity. */
export const rarityClass = (rarity: number): string =>
  RARITY_TEXT[rarity] ?? "";

const ITEM_ICON_SIZE = 36;
const SET_ICON_SIZE = 14;
const STAT_ICON_SIZE = 16;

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

const StatRow = ({
  attr,
  locked = false,
  main = false,
  value,
}: {
  attr: string;
  locked?: boolean;
  main?: boolean;
  /** Formatted value, or null to show the name only. */
  value: string | null;
}) => (
  <li
    className={cn(
      "flex items-center gap-1.5",
      main && "font-medium",
      locked && "text-muted-foreground"
    )}
  >
    <AttributeIcon
      attr={attr}
      className={cn(locked && "opacity-50")}
      size={STAT_ICON_SIZE}
    />
    <span className="min-w-0 truncate">{attributeName(attr)}</span>
    {locked && (
      <Lock aria-label="Locked" className="size-3 shrink-0" role="img" />
    )}
    {value !== null && (
      <span className="ml-auto shrink-0 tabular-nums">{value}</span>
    )}
  </li>
);

const subText = (sub: OwnedSub, mode: StatMode): string | null =>
  sub.unlocked || mode === "potential"
    ? attributeValue(sub.attr, subValue(sub, mode))
    : null;

/** `children` is the footer; `headerAction` sits after the level. */
export const ItemCard = ({
  children,
  className,
  headerAction,
  item,
  mode,
  showOwner = true,
}: {
  children?: ReactNode;
  className?: string;
  headerAction?: ReactNode;
  item: OwnedItem;
  mode: StatMode;
  showOwner?: boolean;
}) => (
  <article
    aria-label={itemName(item.set, item.slot)}
    className={cn(
      "border-border bg-card text-card-foreground flex min-w-0 flex-col border",
      className
    )}
  >
    <header className="flex gap-2 p-2">
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center border",
          RARITY_FRAME[item.rarity]
        )}
      >
        <ItemIcon set={item.set} size={ITEM_ICON_SIZE} slot={item.slot} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline gap-2">
          <ItemName className="min-w-0 truncate" item={item} />
          <span className="text-muted-foreground ml-auto shrink-0 tabular-nums">
            Lv {item.level}
          </span>
          {headerAction !== undefined && (
            <span className="-my-1 shrink-0 self-center">{headerAction}</span>
          )}
        </div>
        <span className="text-muted-foreground flex min-w-0 items-center gap-1">
          <SetIcon set={item.set} size={SET_ICON_SIZE} />
          <span className="truncate">
            {setName(item.set)} · {slotName(item.slot)}
          </span>
        </span>
        {showOwner && item.heroId !== null && (
          <span className="text-muted-foreground truncate">
            On {heroName(item.heroId)}
          </span>
        )}
      </div>
    </header>
    <ul
      aria-label="Stats"
      className="border-border flex flex-col gap-1 border-t px-2 py-1.5"
    >
      <StatRow
        attr={item.main}
        main
        value={attributeValue(item.main, mainValue(item, mode))}
      />
      {item.subs.map((sub) => (
        <StatRow
          attr={sub.attr}
          key={`${sub.attr}-${sub.unlockAt}`}
          locked={!sub.unlocked}
          value={subText(sub, mode)}
        />
      ))}
    </ul>
    {children !== undefined && (
      <footer className="border-border text-muted-foreground mt-auto flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t px-2 py-1.5">
        {children}
      </footer>
    )}
  </article>
);
