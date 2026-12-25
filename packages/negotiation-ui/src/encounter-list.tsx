import { resolveGame } from "@hoh-tools/negotiation/data";
import type { Difficulty, Encounter } from "@hoh-tools/negotiation/data";
import { formatPercent } from "@hoh-tools/negotiation/format";
import { clearChance } from "@hoh-tools/negotiation/openings";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useMemo, useState } from "react";

import { matchesWords, TYPED_REASONS } from "./search-combobox";
import { CHARACTERS } from "./session";

const EASY_FROM = 0.8;
const MEDIUM_FROM = 0.4;

export interface EncounterOdds {
  /** Chance to clear with best play, or null when unknown. */
  chance: number | null;
  encounter: Encounter;
  items: number;
  turns: number;
}

export interface StageOdds {
  encounters: EncounterOdds[];
  stage: number;
}

export interface DifficultyOdds {
  /** Negotiations cleared on average with best play, if wants are random. */
  expectedClears: number;
  stages: StageOdds[];
  total: number;
}

/** Green from 80%, orange from 40%, red below that. */
export const chanceClass = (chance: number | null): string => {
  if (chance === null) {
    return "text-muted-foreground";
  }
  if (chance >= EASY_FROM) {
    return "text-fb-green";
  }
  return chance >= MEDIUM_FROM ? "text-fb-orange" : "text-fb-red";
};

/** Clear chances of every negotiation in a difficulty, for the player's age. */
export const difficultyOdds = (
  difficulty: Difficulty,
  age: number
): DifficultyOdds => {
  const stages = difficulty.stages.map((stage): StageOdds => ({
    encounters: stage.encounters.map((encounter): EncounterOdds => {
      const game = resolveGame(encounter.gameId, age);
      return {
        chance: clearChance(CHARACTERS, game.pool.length, game.turns),
        encounter,
        items: game.pool.length,
        turns: game.turns,
      };
    }),
    stage: stage.stage,
  }));
  const all = stages.flatMap((stage) => stage.encounters);
  let expectedClears = 0;
  for (const odds of all) {
    expectedClears += odds.chance ?? 0;
  }
  return { expectedClears, stages, total: all.length };
};

export const useDifficultyOdds = (
  difficulty: Difficulty,
  age: number
): DifficultyOdds =>
  useMemo(() => difficultyOdds(difficulty, age), [age, difficulty]);

const OddsText = ({ odds }: { odds: EncounterOdds }) => (
  <span className="text-muted-foreground shrink-0">
    {odds.items} items · {odds.turns} turns ·{" "}
    <span className={cn("font-mono tabular-nums", chanceClass(odds.chance))}>
      {odds.chance === null ? "?" : formatPercent(odds.chance)}
    </span>
  </span>
);

const encounterName = (encounter: Encounter): string =>
  `Stage ${encounter.stage + 1} · Encounter ${encounter.encounterId + 1}`;

/** Base UI reads grouped items from `items`. */
interface EncounterGroup {
  items: EncounterOdds[];
  value: string;
}

/** "stage 3 encounter 2 enc 2 3-2", so any of those finds it. */
const searchText = (encounter: Encounter): string => {
  const stage = encounter.stage + 1;
  const number = encounter.encounterId + 1;
  return `stage ${stage} encounter ${number} enc ${number} ${stage}-${number}`;
};

const encounterLabel = (odds: EncounterOdds): string =>
  encounterName(odds.encounter);

const isSameEncounter = (item: EncounterOdds, value: EncounterOdds): boolean =>
  item.encounter.key === value.encounter.key;

/** One searchable list of every negotiation of the difficulty, grouped by stage. */
export const EncounterSelect = ({
  encounterKey,
  id,
  odds,
  onSelect,
}: {
  encounterKey: string;
  id: string;
  odds: DifficultyOdds;
  onSelect: (key: string) => void;
}) => {
  const [search, setSearch] = useState("");
  const selected =
    odds.stages
      .flatMap((stage) => stage.encounters)
      .find((entry) => entry.encounter.key === encounterKey) ?? null;
  const groups = useMemo(
    () =>
      odds.stages
        .map((stage): EncounterGroup => ({
          items: stage.encounters.filter((entry) =>
            matchesWords(searchText(entry.encounter), search)
          ),
          value: `Stage ${stage.stage + 1}`,
        }))
        .filter((group) => group.items.length > 0),
    [odds, search]
  );

  return (
    <Combobox<EncounterOdds>
      autoHighlight
      filter={null}
      inputValue={search}
      isItemEqualToValue={isSameEncounter}
      itemToStringLabel={encounterLabel}
      items={groups}
      onInputValueChange={(text, details) => {
        if (TYPED_REASONS.has(details.reason)) {
          setSearch(text);
        }
      }}
      onValueChange={(next) => {
        setSearch("");
        if (next !== null && next.encounter.key !== encounterKey) {
          onSelect(next.encounter.key);
        }
      }}
      value={selected}
    >
      <ComboboxInput
        className="min-w-64"
        id={id}
        placeholder={
          selected === null ? "Pick a negotiation" : encounterLabel(selected)
        }
        showClear={search !== ""}
      />
      <ComboboxContent className="min-w-80">
        <ComboboxEmpty>No negotiation matches.</ComboboxEmpty>
        <ComboboxList>
          {(group: EncounterGroup) => (
            <ComboboxGroup items={group.items} key={group.value}>
              <ComboboxLabel className="bg-popover sticky top-0 z-10 font-medium">
                {group.value}
              </ComboboxLabel>
              <ComboboxCollection>
                {(entry: EncounterOdds) => (
                  <ComboboxItem
                    className="justify-between gap-3"
                    key={entry.encounter.key}
                    value={entry}
                  >
                    <span className="font-medium">
                      Encounter {entry.encounter.encounterId + 1}
                    </span>
                    <OddsText odds={entry} />
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
