/**
 * Extracts the names and phases the event calendar shows. The events themselves come from the
 * player's game (`InGameEventPush`); they carry ids and dates only.
 *
 * Inputs (`SOURCES.events` in scripts/sources.ts):
 *   gamedesign/WoADefinitionDTO.json   when the Battle for Atlantis conflict phase starts and ends
 *   loca/Base.IngameEvents             event names, Elite Arena rules
 *   loca/Base.Calendar_components      names of allied cultures ("Allied Cultures: Arabia - Petra"),
 *                                      descriptions of hero promotions
 *   loca/Base.Heroes                   hero names, for hero promotions
 *   others                             names of events that have none of their own
 *
 * Output: src/events/data.json (see src/events/types.ts).
 *
 * Usage: bun scripts/extract/events.ts (or `bun run update` for every feature)
 */
import type {
  AtlantisPhase,
  EventData,
  EventText,
} from "../../src/events/types.ts";
import { sourceReader, writeData } from "../lib.ts";

interface RawAtlantis {
  /** Durations since the event's start: "172800s". */
  conflict_phase_end: string;
  conflict_phase_start: string;
  id: string;
}

const EVENT_NAME = /^Base\.IngameEvents\.(?<id>.+)_Name$/u;
const RULE_NAME =
  /^Base\.IngameEvents\.(?<id>EliteArena\d+)_RotationMechanic_Name$/u;
const CITY_NAME = /^Base\.Calendar_components\.(?<id>EventCity_.+)_Name$/u;
/** The other events' descriptions don't say what changes. */
const DESCRIPTION =
  /^Base\.Calendar_components\.(?<id>[^.]*RateUp[^.]*)_Desc$/u;
const TAG = /<[^>]*>/gu;
const SPACES = /\s+/gu;
const HERO_NAME = /^Base\.Heroes\.hero\.(?<id>[^.]+)_Name$/u;
const CITY_LABEL = "Allied Cultures: ";
const SECONDS = /^(?<seconds>\d+)s$/u;
const MS_PER_SECOND = 1000;

/** Events the game names outside `Base.IngameEvents`, or calls something else in its calendar. */
const NAME_KEYS: Readonly<Record<string, string>> = {
  ArenaShop: "Base.HarborShopPanel.PvPArena.ShopName",
  AtlantisShop: "Base.HarborShopPanel.Atlantis.ShopName",
  ChronoShop: "Base.HarborShopPanel.Chrono.ShopName",
  PiggyBank_researchPoints: "Base.PiggyBanks.researchPointsEvent_Name",
  PvP: "Base.UnlockableFeatures.Pvp",
  TreasureHuntShop: "Base.HarborShopPanel.TreasureHunt.ShopName",
  daily_shop_offers: "Base.DailyOfferPanel.Title",
  woa_event: "Base.WoA.Header",
};
const ELITE_ARENA_KEY = "Base.UnlockableFeatures.Elitearena";

const source = sourceReader("events");
const [loca, atlantis] = await Promise.all([
  source.loca(),
  source.gamedesign<RawAtlantis[]>("WoADefinitionDTO.json"),
]);

const text = (key: string): string => {
  const value = loca[key]?.[0];
  if (value === undefined) {
    throw new Error(`The loca files have no ${key}`);
  }
  return value;
};

/** Every text whose key matches, by the pattern's `id` group. */
const textsById = (pattern: RegExp): [id: string, value: string][] =>
  Object.keys(loca).flatMap((key) => {
    const id = key.match(pattern)?.groups?.id;
    return id === undefined ? [] : [[id, text(key)] as [string, string]];
  });

/** The text of the game's markup, in one paragraph. */
const plain = (html: string): string =>
  html.replaceAll(TAG, " ").replaceAll(SPACES, " ").trim();

const milliseconds = (duration: string): number => {
  const seconds = duration.match(SECONDS)?.groups?.seconds;
  if (seconds === undefined) {
    throw new Error(`Not a duration in seconds: ${duration}`);
  }
  return Number(seconds) * MS_PER_SECOND;
};

const [definition] = atlantis;
if (definition === undefined || atlantis.length > 1) {
  throw new Error(
    `Expected one Battle for Atlantis definition, found ${atlantis.length}`
  );
}
const phase = (id: string, startsAfter: number): AtlantisPhase => ({
  description: text(`Base.EventCalendar.WoA_${id}_Description`),
  name: text(`Base.EventCalendar.WoA_${id}_Title`),
  startsAfter,
});

const eliteArenaRules = Object.fromEntries(
  textsById(RULE_NAME).map(([id, name]): [string, EventText] => [
    id,
    {
      description: text(`Base.IngameEvents.${id}_RotationMechanic_Desc`),
      name,
    },
  ])
);

const data: EventData = {
  atlantisPhases: [
    phase("Preparation", 0),
    phase("Conflict", milliseconds(definition.conflict_phase_start)),
    phase("Resolution", milliseconds(definition.conflict_phase_end)),
  ],
  descriptions: Object.fromEntries(
    textsById(DESCRIPTION).map(([id, html]) => [id, plain(html)])
  ),
  eliteArenaRules,
  heroes: Object.fromEntries(textsById(HERO_NAME)),
  names: {
    ...Object.fromEntries(
      textsById(EVENT_NAME).filter(([id]) => !id.endsWith("_RotationMechanic"))
    ),
    ...Object.fromEntries(
      textsById(CITY_NAME).map(([id, name]) => [
        id,
        name.startsWith(CITY_LABEL) ? name.slice(CITY_LABEL.length) : name,
      ])
    ),
    ...Object.fromEntries(
      Object.keys(eliteArenaRules).map((id) => [id, text(ELITE_ARENA_KEY)])
    ),
    ...Object.fromEntries(
      Object.entries(NAME_KEYS).map(([id, key]) => [id, text(key)])
    ),
  },
};

const outFile = await writeData("events", data);

process.stdout.write(
  `events: ${Object.keys(data.names).length} events, ${Object.keys(data.heroes).length} heroes, ${data.atlantisPhases.length} Atlantis phases -> ${outFile}\n`
);
