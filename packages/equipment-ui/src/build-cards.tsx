import {
  heroName,
  setDescription,
  setName,
  SLOT_IDS,
  slotName,
} from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { cn } from "@hoh-tools/ui/lib/utils";

import { SetIcon, SlotIcon } from "./icons.tsx";
import { ItemCard } from "./item-card.tsx";

const SLOT_ICON_SIZE = 18;
const SET_BADGE_ICON_SIZE = 16;

export const SetBadges = ({ sets }: { sets: readonly string[] }) =>
  sets.length === 0 ? (
    <span className="text-muted-foreground">No set bonus</span>
  ) : (
    <span className="flex flex-wrap gap-1">
      {sets.map((set) => (
        <span
          className="bg-secondary text-secondary-foreground flex items-center gap-1 px-1.5 py-0.5"
          key={set}
          title={setDescription(set)}
        >
          <SetIcon set={set} size={SET_BADGE_ICON_SIZE} />
          {setName(set)}
        </span>
      ))}
    </span>
  );

/** One card per slot, changed slots highlighted; a grid on wide screens. */
export const SlotCards = ({
  current,
  heroId,
  items,
  mode,
}: {
  current?: readonly OwnedItem[];
  heroId: string;
  items: readonly OwnedItem[];
  mode: StatMode;
}) => (
  <ul className="grid gap-2 @xl:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-5">
    {SLOT_IDS.map((slot) => {
      const item = items.find((candidate) => candidate.slot === slot);
      const before = current?.find((candidate) => candidate.slot === slot);
      const changed = current !== undefined && item?.id !== before?.id;
      const takenFrom =
        item !== undefined && item.heroId !== null && item.heroId !== heroId
          ? item.heroId
          : null;
      return (
        <li className="flex" key={slot}>
          {item === undefined ? (
            <div className="border-border text-muted-foreground flex flex-1 items-center gap-2 border border-dashed p-2">
              <SlotIcon size={SLOT_ICON_SIZE} slot={slot} />
              {slotName(slot)}: empty
            </div>
          ) : (
            <ItemCard
              className={cn("flex-1", changed && "border-primary/60")}
              item={item}
              mode={mode}
              showOwner={false}
            >
              {changed && <span className="text-primary">New</span>}
              {takenFrom !== null && (
                <span className="text-amber-700 dark:text-amber-400">
                  From {heroName(takenFrom)}
                </span>
              )}
            </ItemCard>
          )}
        </li>
      );
    })}
  </ul>
);
