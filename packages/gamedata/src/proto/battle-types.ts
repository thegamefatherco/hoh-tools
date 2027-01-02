/** Battles as the readers give them. Plain JSON, so it can be stored. */

/** Where a battle was fought. `type` is the game's message, such as "HistoricBattleLocationDTO". */
export interface BattleLocation {
  /** The battle's definition: "pvp", "Encounter_8_0_35". */
  battlefield?: string;
  /** Campaign and historic battles: "Normal". */
  difficulty?: string;
  /** Campaign and historic battles: "EmeraldHighlands_1_2". */
  encounter?: string;
  eventId?: string;
  /** Treasure Hunt: 0-based difficulty, stage and encounter. */
  hunt?: { encounter: number; stage: number; tier: number };
  opponent?: BattlePlayer;
  /** Battle for Atlantis: the point of interest. */
  poi?: number;
  /** "PvP" or "EliteArena…". */
  pvp?: string;
  /** Elite Arena: the 0-based stage of the match. */
  stage?: number;
  type: string;
}

export interface BattlePlayer {
  alliance?: string;
  id: string;
  name: string;
  power?: number;
}

/** A piece of equipment in a line-up. Ids have no prefix ("Ring", "Voyager", "BaseDamageBonus"). */
export interface BattleGear {
  level: number;
  main: string;
  rarity: number;
  set: string;
  slot: string;
}

/** One living or dead body on the battlefield: a hero, or a single soldier of a squad. */
export interface BattleBody {
  focus: number;
  health: number;
  /** Its id within the battle, which everything else refers to. */
  id: number;
}

export interface BattleUnit {
  abilities: string[];
  ascension: number;
  awakening: number;
  /** One for a hero, one per soldier for a squad. */
  bodies: BattleBody[];
  gear: BattleGear[];
  /** "Hatshepsut", "IberianEra_Player_Jinete". */
  id: string;
  level: number;
  /** "Lyre", and its level. */
  relic?: { id: string; level: number };
}

/** A hero with the soldiers that fight next to them; either can be missing. */
export interface BattleSquad {
  hero: BattleUnit | null;
  slot: number;
  support: BattleUnit | null;
}

/** What a hero or the soldiers of a squad did in a whole battle. */
export interface UnitTotals {
  /** How often each ability was used, by id ("Lyre_14"). */
  abilities: Record<string, number>;
  dealt: number;
  healed: number;
  id: string;
  spawned: UnitTotals[];
  taken: number;
}

export interface SquadTotals {
  hero: UnitTotals | null;
  support: UnitTotals | null;
}

export interface BattleTotals {
  enemies: SquadTotals[];
  /** Health left at the end, as a share of the start. */
  enemyHealth: number;
  own: SquadTotals[];
  ownHealth: number;
}

/** What the player did in a battle, in seconds on the clock that also runs during abilities. */
export interface BattleInput {
  at: number;
  /** Null for switching auto battle on or off. */
  bodyId: number | null;
  kind: "ability" | "auto";
}

export type BattleResult = "active" | "lost" | "won";

/** Changes a game call makes to what is known about a battle. */
export type BattleEvent =
  | {
      battleId: string;
      enemies: BattleSquad[];
      kind: "start";
      location: BattleLocation | null;
      own: BattleSquad[];
      result: BattleResult;
      stars: number;
    }
  | {
      battleId: string;
      /** The clock that runs during abilities too, in seconds since the battle began. */
      clock: number;
      /** Seconds fought since the battle began, without abilities. */
      fought: number;
      inputs: BattleInput[];
      isAuto: boolean;
      kind: "wave";
      /** Health and Focus of every body when the wave ended, by id. */
      left: BattleBody[];
      location: BattleLocation | null;
      /** The enemies of the next wave; empty when the battle is over. */
      nextEnemies: BattleSquad[];
      result: BattleResult;
      /** 1 is real time. */
      speed: number;
      stars: number;
      totals: BattleTotals | null;
    }
  | { battleId: string; kind: "totals"; totals: BattleTotals }
  | { battles: PastBattle[]; kind: "past" };

/** A battle from one of the game's own logs. */
export interface PastBattle {
  /** When it ended, in milliseconds since the epoch. */
  at: number;
  battleId: string;
  enemies: BattleSquad[];
  location: BattleLocation;
  own: BattleSquad[];
  /** What it did to the player's rating. */
  points?: number;
  result: BattleResult | null;
  /** Who attacked, for who reads this to find out which side the player was on. */
  attacker?: BattlePlayer;
  defender?: BattlePlayer;
}
