/**
 * Extracts the compact game data the solver needs from the raw game exports.
 *
 * Inputs (`SOURCES.negotiation` in scripts/sources.ts):
 *   gamedesign/NegotiationGameDefinitionDTO.json       negotiation games: item pool + turns per age
 *   gamedesign/NegotiationGameGiftsDefinitionDTO.json  what each pool item resolves to per age
 *   gamedesign/ResourceDefinitionDTO.json              maps (age, good_index) -> resource id for goods
 *   startup/TreasureHuntDifficultiesDTO.json           difficulty -> stage -> encounter -> negotiation
 *
 * Output: src/negotiation/data.json (see src/negotiation/types.ts).
 *
 * Usage: bun scripts/extract/negotiation.ts (or `bun run update` for every feature)
 */
import { AGE_IDS, ageIndexOf, shortId } from "../../src/negotiation/ages.ts";
import type {
  DifficultyEntry,
  EncounterEntry,
  GameBand,
  GameData,
  GameEntry,
  GiftRow,
  PoolEntry,
  StageEntry,
} from "../../src/negotiation/types.ts";
import { sourceReader, writeData } from "../lib.ts";

interface RawGift {
  amount: number | string;
  number?: number;
  offset?: number;
  resource_id?: string;
}
interface RawMapping {
  values: { then: { gift: RawGift }; when: string }[];
}
interface RawGiftDefinition {
  id: string;
  mapping: RawMapping;
}
interface RawGame {
  game_component: {
    values: {
      then: {
        possible_gifts: {
          factor: number;
          gift: { id: string; mapping?: RawMapping };
        }[];
        turns: number;
      };
      when: string;
    }[];
  };
  id: string;
}
interface RawResource {
  age?: string;
  cities?: string[];
  id: string;
  resource_type?: string;
  traits?: { "@type": string; good_index?: number }[];
}
interface RawDifficulty {
  difficulty?: number;
  recommended_power: number;
  stages: {
    encounters: {
      encounter_id?: number;
      negotiation_definition_id?: string;
      section?: number;
    }[];
    stage?: number;
  }[];
}

const source = sourceReader("negotiation");
const MAIN_CITY = "city.City_Capital";
const DIGITS = /\d+/gu;

/**
 * Age index of a band's `when`. An age missing from AGE_IDS would be written as -1, which the
 * solver's band lookup treats as "from the start", so it fails here instead.
 */
const bandAgeIndex = (when: string, owner: string): number => {
  const index = ageIndexOf(when);
  if (index < 0) {
    throw new Error(
      `${owner} has a band for ${when}, which is not in AGE_IDS (src/negotiation/ages.ts)`
    );
  }
  return index;
};

const giftRows = (mapping: RawMapping, giftId: string): GiftRow[] =>
  mapping.values.map(({ when, then }): GiftRow => {
    const { gift } = then;
    const age = bandAgeIndex(when, `Gift ${giftId}`);
    if (gift.resource_id !== undefined) {
      return [age, "r", shortId(gift.resource_id), gift.amount];
    }
    // Good gift: only the good's number and an age offset relative to the player's age.
    return [age, "g", gift.number ?? 0, gift.offset ?? 0, gift.amount];
  });

const numbersIn = (id: string): number[] =>
  (id.match(DIGITS) ?? []).map(Number);

const compareNumberLists = (left: number[], right: number[]): number => {
  const shared = Math.min(left.length, right.length);
  for (let index = 0; index < shared; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return left.length - right.length;
};

/** Treasure Hunt games first, then by the numbers in the id, then by id. */
const compareGames = ([left]: GameEntry, [right]: GameEntry): number => {
  const leftGroup = left.includes("ATH") ? 0 : 1;
  const rightGroup = right.includes("ATH") ? 0 : 1;
  if (leftGroup !== rightGroup) {
    return leftGroup - rightGroup;
  }
  const byNumbers = compareNumberLists(numbersIn(left), numbersIn(right));
  if (byNumbers !== 0) {
    return byNumbers;
  }
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
};

const buildGames = (
  rawGames: RawGame[],
  gifts: Record<string, GiftRow[]>
): GameEntry[] => {
  const games = rawGames.map((game): GameEntry => {
    const bands = game.game_component.values.map(({ when, then }): GameBand => {
      const pool = then.possible_gifts.map(({ gift, factor }): PoolEntry => {
        const giftId = shortId(gift.id);
        // A gift may carry its own definition when it is missing from the gifts export.
        if (gifts[giftId] === undefined && gift.mapping !== undefined) {
          gifts[giftId] = giftRows(gift.mapping, giftId);
        }
        if (gifts[giftId] === undefined) {
          throw new Error(
            `Gift ${giftId} of game ${game.id} has no definition`
          );
        }
        return [giftId, factor];
      });
      return [bandAgeIndex(when, `Game ${game.id}`), then.turns, pool];
    });
    return [shortId(game.id), bands];
  });
  return games.toSorted(compareGames);
};

const buildGoods = (resources: RawResource[]): GameData["goods"] => {
  const goods: GameData["goods"] = {};
  for (const resource of resources) {
    const isMainCityGood =
      resource.resource_type === "good" &&
      resource.age !== undefined &&
      (resource.cities ?? []).includes(MAIN_CITY);
    const ageIndex = isMainCityGood ? ageIndexOf(resource.age ?? "") : -1;
    const goodIndex = (resource.traits ?? []).find((trait) =>
      trait["@type"].endsWith("GoodTraitDTO")
    )?.good_index;
    if (ageIndex >= 0 && goodIndex !== undefined) {
      const forAge = goods[String(ageIndex)] ?? {};
      forAge[String(goodIndex)] = resource.id;
      goods[String(ageIndex)] = forAge;
    }
  }
  return goods;
};

const buildDifficulties = (
  rawDiffs: RawDifficulty[],
  games: GameEntry[]
): DifficultyEntry[] => {
  const indexOf = new Map(games.map(([gameId], index) => [gameId, index]));
  const missing = new Set<string>();
  const diffs = rawDiffs.map((diff): DifficultyEntry => {
    const stages = diff.stages.map((stage): StageEntry => {
      const encounters: EncounterEntry[] = [];
      for (const encounter of stage.encounters) {
        // Encounters without a negotiation are battles.
        if (encounter.negotiation_definition_id !== undefined) {
          const gameId = shortId(encounter.negotiation_definition_id);
          const gameIndex = indexOf.get(gameId);
          if (gameIndex === undefined) {
            missing.add(gameId);
          }
          encounters.push([
            encounter.encounter_id ?? 0,
            encounter.section ?? 0,
            gameIndex ?? -1,
            stage.encounters.length,
          ]);
        }
      }
      return [stage.stage ?? 0, encounters];
    });
    return [diff.difficulty ?? 0, diff.recommended_power, stages];
  });
  if (missing.size > 0) {
    throw new Error(
      `Difficulties reference negotiation games missing from the games export: ${[...missing].toSorted().join(", ")}`
    );
  }
  return diffs;
};

const [rawGames, rawGifts, rawResources, rawDiffs] = await Promise.all([
  source.gamedesign<RawGame[]>("NegotiationGameDefinitionDTO.json"),
  source.gamedesign<RawGiftDefinition[]>(
    "NegotiationGameGiftsDefinitionDTO.json"
  ),
  source.gamedesign<RawResource[]>("ResourceDefinitionDTO.json"),
  source.startup<RawDifficulty[]>("TreasureHuntDifficultiesDTO.json"),
]);

const gifts: Record<string, GiftRow[]> = {};
for (const gift of rawGifts) {
  const giftId = shortId(gift.id);
  gifts[giftId] = giftRows(gift.mapping, giftId);
}
const games = buildGames(rawGames, gifts);
const data: GameData = {
  ages: [...AGE_IDS],
  diffs: buildDifficulties(rawDiffs, games),
  games,
  gifts,
  goods: buildGoods(rawResources),
};

const outFile = await writeData("negotiation", data);

const encounterCount = data.diffs
  .flatMap((difficulty) => difficulty[2])
  .reduce((total, [, encounters]) => total + encounters.length, 0);
process.stdout.write(
  `negotiation: ${games.length} games, ${Object.keys(gifts).length} gifts, ${data.diffs.length} difficulties, ${encounterCount} negotiation encounters -> ${outFile}\n`
);
