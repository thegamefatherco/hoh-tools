import { EVENT_DATA } from "@hoh-tools/gamedata/events";
import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

/** What the calendar shows for an event the game listed: its lane, name, icon and phases. */

/** Top to bottom, like the game's calendar. The colours in globals.css follow this order. */
export const LANES = [
  { id: "pass", label: "Season pass" },
  { id: "seasonal", label: "Seasonal event" },
  { id: "challenge", label: "Event challenges" },
  { id: "promotion", label: "Hero promotions" },
  { id: "culture", label: "Allied cultures" },
  { id: "hunt", label: "Treasure Hunt" },
  { id: "atlantis", label: "Battle for Atlantis" },
  { id: "arena", label: "Arenas" },
  { id: "other", label: "Other events" },
  { id: "extra", label: "Shops and offers" },
] as const;

export type LaneId = (typeof LANES)[number]["id"];

export interface EventPhase {
  description: string;
  endsAt: number;
  name: string;
  startsAt: number;
}

export interface CalendarEvent extends GameEvent {
  /** Name of a file in `assets/`, without its extension. */
  icon: string;
  lane: LaneId;
  /** Parts of the event with their own dates; empty for most. */
  phases: EventPhase[];
  /** The rule that sets this run apart, such as this week's Elite Arena boost. */
  rule: { description: string; name: string } | null;
  title: string;
}

export type EventStatus = "ended" | "running" | "upcoming";

const ELITE_ARENA = /^EliteArena/u;
const HERO_RATE_UP = /RateUp_(?<hero>[^_]+)$/u;
const CITY = /^EventCity_(?<culture>[^_]+)/u;
const WORD_BREAK = /_+|(?<=[a-z\d])(?=[A-Z])/gu;

/**
 * The component that decides an event's lane, most telling first: a seasonal event also has a
 * season pass, and an allied culture also has promotions and reward lanes.
 */
const LANE_BY_COMPONENT: readonly (readonly [string, LaneId])[] = [
  ["LoginEventDefinitionDTO", "extra"],
  ["PiggyBankDefinitionDTO", "extra"],
  ["HarborShopDefinitionDTO", "extra"],
  ["EventCityComponentDTO", "culture"],
  ["HeroTreasureHuntEventComponentDTO", "hunt"],
  ["WoADefinitionDTO", "atlantis"],
  ["PvpEventComponentDTO", "arena"],
  ["ChestEventDefinitionDTO", "seasonal"],
  ["MergeEventDefinitionDTO", "seasonal"],
  ["LabyrinthEventComponentDTO", "seasonal"],
  ["SeasonPassDefinitionDTO", "pass"],
  ["LeaderboardPlayerResourceEventComponentDTO", "challenge"],
  ["RewardLaneEventComponentDTO", "challenge"],
  ["RiftPromotionEventComponentDTO", "promotion"],
  ["RiftEventComponentDTO", "promotion"],
];
const SHOP_OFFERS = "ShopOfferEventComponentDTO";

const ICONS: Readonly<Record<LaneId, string>> = {
  arena: "arena",
  atlantis: "atlantis",
  challenge: "event",
  culture: "culture",
  extra: "shop",
  hunt: "treasure-hunt",
  other: "event",
  pass: "season-pass",
  promotion: "portal",
  seasonal: "event",
};

/** City crests by the culture in the event's id ("EventCity_Arabia_Petra"). */
const CRESTS: Readonly<Record<string, string>> = {
  AncientEgyptEvent: "culture-ancient-egypt",
  Arabia: "culture-arabia",
  China: "culture-china",
  Egypt: "culture-egypt",
  Ithaka: "culture-ithaka",
  Mayas: "culture-maya",
  Vikings: "culture-vikings",
};

export const laneOf = (event: GameEvent): LaneId => {
  const components = new Set(event.components);
  const match = LANE_BY_COMPONENT.find(([component]) =>
    components.has(component)
  );
  if (match !== undefined) {
    return match[1];
  }
  const isOnlyOffers = components.size === 1 && components.has(SHOP_OFFERS);
  return isOnlyOffers ? "extra" : "other";
};

/** "SomeNew_EventName_2" → "Some New Event Name 2", for events the game data has no name for. */
const readable = (id: string): string => id.replaceAll(WORD_BREAK, " ").trim();

/** The name of an event; every run of it has the same. */
export const titleOf = (definitionId: string): string => {
  const name = EVENT_DATA.names[definitionId];
  if (name !== undefined) {
    return name;
  }
  const hero = definitionId.match(HERO_RATE_UP)?.groups?.hero;
  return (
    (hero === undefined ? undefined : EVENT_DATA.heroes[hero]) ??
    readable(definitionId)
  );
};

const iconOf = (definitionId: string, lane: LaneId): string => {
  if (ELITE_ARENA.test(definitionId)) {
    return "elite-arena";
  }
  const culture = definitionId.match(CITY)?.groups?.culture;
  return (culture === undefined ? undefined : CRESTS[culture]) ?? ICONS[lane];
};

const atlantisPhases = (event: GameEvent): EventPhase[] =>
  EVENT_DATA.atlantisPhases
    .map(({ description, name, startsAfter }, index, phases) => {
      const next = phases[index + 1];
      return {
        description,
        endsAt:
          next === undefined
            ? event.endsAt
            : Math.min(event.startsAt + next.startsAfter, event.endsAt),
        name,
        startsAt: event.startsAt + startsAfter,
      };
    })
    .filter((phase) => phase.startsAt < phase.endsAt);

export const toCalendarEvent = (event: GameEvent): CalendarEvent => {
  const lane = laneOf(event);
  return {
    ...event,
    icon: iconOf(event.definitionId, lane),
    lane,
    phases: lane === "atlantis" ? atlantisPhases(event) : [],
    rule: EVENT_DATA.eliteArenaRules[event.definitionId] ?? null,
    title: titleOf(event.definitionId),
  };
};

export const laneLabel = (lane: LaneId): string =>
  LANES.find((entry) => entry.id === lane)?.label ?? "";

/** The game's state is from when it was read; the dates tell what is true now. */
export const statusAt = (
  { endsAt, startsAt }: { endsAt: number; startsAt: number },
  now: number
): EventStatus => {
  if (now < startsAt) {
    return "upcoming";
  }
  return now < endsAt ? "running" : "ended";
};

const STATUS_ORDER: Readonly<Record<EventStatus, number>> = {
  ended: 2,
  running: 0,
  upcoming: 1,
};

/** Running events first (ending soonest first), then upcoming ones, then the ended ones. */
export const bySearchOrder =
  (now: number) =>
  (left: CalendarEvent, right: CalendarEvent): number => {
    const status = statusAt(left, now);
    const byStatus = STATUS_ORDER[status] - STATUS_ORDER[statusAt(right, now)];
    if (byStatus !== 0) {
      return byStatus;
    }
    if (status === "ended") {
      return right.endsAt - left.endsAt;
    }
    return status === "running"
      ? left.endsAt - right.endsAt
      : left.startsAt - right.startsAt;
  };

/** Whether every word of `query` is in the event's name, category, rule or id. */
export const matchesQuery = (event: CalendarEvent, query: string): boolean => {
  const text =
    `${event.title} ${laneLabel(event.lane)} ${event.rule?.name ?? ""} ${readable(event.definitionId)}`.toLowerCase();
  return query
    .toLowerCase()
    .split(" ")
    .every((word) => text.includes(word));
};
