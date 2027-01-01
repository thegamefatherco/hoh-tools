/** Event data written by `scripts/extract/events.ts`. Ids drop their type prefix (`event.`, `hero.`). */

export interface EventText {
  description: string;
  name: string;
}

/** A part of a Battle for Atlantis event. */
export interface AtlantisPhase extends EventText {
  /** When the phase starts, in milliseconds after the event does. It ends when the next one starts. */
  startsAfter: number;
}

export interface EventData {
  /** Battle for Atlantis, in order. */
  atlantisPhases: AtlantisPhase[];
  /** The game's own text about a hero promotion, by event ("SingleHeroRateUp_Achilles"). */
  descriptions: Record<string, string>;
  /** The rule that changes every week in the Elite Arena, by event ("EliteArena1"). */
  eliteArenaRules: Record<string, EventText>;
  /** Hero names by id ("AlexanderTheGreat"). */
  heroes: Record<string, string>;
  /** Event names by id ("SeasonPass_32"). */
  names: Record<string, string>;
}
