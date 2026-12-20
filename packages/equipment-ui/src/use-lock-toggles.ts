import { useState } from "react";

import { errorText } from "./game-actions.ts";
import type { GameActions } from "./game-actions.ts";

export interface LockToggles {
  error: string | null;
  isBusy: (itemId: string) => boolean;
  isLocked: (itemId: string) => boolean;
  toggle: (itemId: string) => void;
}

/** Locks and unlocks items in the game; null while the locked items aren't known. */
export const useLockToggles = ({
  actions,
  locked,
  onChanged,
  server,
}: {
  actions: GameActions | undefined;
  locked: readonly string[] | undefined;
  onChanged: () => void;
  server: string | null;
}): LockToggles | null => {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  if (actions === undefined || locked === undefined || server === null) {
    return null;
  }
  const lockedIds = new Set(locked);

  const send = async (itemId: string): Promise<void> => {
    setError(null);
    setBusy((current) => new Set([...current, itemId]));
    try {
      await actions.setLocked(server, itemId, !lockedIds.has(itemId));
      onChanged();
    } catch (error_) {
      setError(errorText(error_));
    }
    setBusy((current) => new Set([...current].filter((id) => id !== itemId)));
  };

  return {
    error,
    isBusy: (itemId) => busy.has(itemId),
    isLocked: (itemId) => lockedIds.has(itemId),
    toggle: (itemId) => {
      void send(itemId);
    },
  };
};
