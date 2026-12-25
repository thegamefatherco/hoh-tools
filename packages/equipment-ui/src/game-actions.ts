/**
 * Actions on the player's equipment, sent to the game by the host (the extension). Each one
 * resolves once the game accepted it and rejects with an error the player can read. Item ids are
 * `OwnedItem.id`, hero ids `OwnedHero.id`.
 */
export interface GameActions {
  equip: (server: string, itemId: string, heroId: string) => Promise<void>;
  /** Reloads the game tab the last action was sent from. */
  reloadGame: (server: string) => Promise<void>;
  sell: (server: string, itemIds: readonly string[]) => Promise<void>;
  setLocked: (server: string, itemId: string, locked: boolean) => Promise<void>;
  unequip: (server: string, itemId: string) => Promise<void>;
}

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
