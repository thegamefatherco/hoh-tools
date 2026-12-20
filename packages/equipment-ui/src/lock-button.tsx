import { itemName } from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import { Button } from "@hoh-tools/ui/components/button";
import { cn } from "@hoh-tools/ui/lib/utils";
import { LockKeyhole, LockKeyholeOpen } from "lucide-react";

import type { LockToggles } from "./use-lock-toggles.ts";

/** Locks or unlocks an item in the game; locked items can't be sold. */
export const LockButton = ({
  item,
  locks,
}: {
  item: OwnedItem;
  locks: LockToggles;
}) => {
  const isLocked = locks.isLocked(item.id);
  const Icon = isLocked ? LockKeyhole : LockKeyholeOpen;
  return (
    <Button
      aria-label={`Lock ${itemName(item.set, item.slot)}`}
      aria-pressed={isLocked}
      className={cn(!isLocked && "text-muted-foreground")}
      disabled={locks.isBusy(item.id)}
      onClick={() => {
        locks.toggle(item.id);
      }}
      size="icon-xs"
      title={isLocked ? "Locked in the game: click to unlock" : "Lock in game"}
      variant="ghost"
    >
      <Icon aria-hidden />
    </Button>
  );
};
