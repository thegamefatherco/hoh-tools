import {
  AGE_COUNT,
  AGE_LABELS,
  DIFFICULTIES,
} from "@hoh-tools/negotiation/data";
import type { Difficulty } from "@hoh-tools/negotiation/data";
import { formatCount } from "@hoh-tools/negotiation/format";
import { Button } from "@hoh-tools/ui/components/button";
import { ComboboxItem } from "@hoh-tools/ui/components/combobox";
import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { Dispatch } from "react";
import { useMemo } from "react";

import {
  chanceClass,
  difficultyOdds,
  EncounterSelect,
  useDifficultyOdds,
} from "./encounter-list";
import type { DifficultyOdds } from "./encounter-list";
import { SearchCombobox } from "./search-combobox";
import type { Action, Game, Setup } from "./session";

const AGES: readonly number[] = AGE_LABELS.map((_, age) => age);

const difficultyName = (difficulty: Difficulty): string =>
  `Difficulty ${difficulty.difficulty + 1}`;

const difficultyDetails = (difficulty: Difficulty): string => {
  const encounters = difficulty.stages.reduce(
    (sum, stage) => sum + stage.encounters.length,
    0
  );
  return `${formatCount(difficulty.recommendedPower)} power · ${difficulty.stages.length} stages · ${encounters} negotiations`;
};

const difficultySearch = (difficulty: Difficulty): string =>
  `${difficultyName(difficulty)} ${difficulty.difficulty + 1} ${difficulty.recommendedPower}`;

const ageName = (age: number): string => AGE_LABELS[age] ?? `Age ${age + 1}`;

const ageSearch = (age: number): string => `${ageName(age)} ${age + 1}`;

/** "≈7.2 / 20 cleared", coloured by the share cleared. */
const ClearsBadge = ({ odds }: { odds: DifficultyOdds }) => (
  <span
    className={cn(
      "bg-muted shrink-0 px-1.5 font-mono tabular-nums",
      chanceClass(odds.total === 0 ? null : odds.expectedClears / odds.total)
    )}
    title="Negotiations cleared on average with best play, if wants are random"
  >
    ≈{odds.expectedClears.toFixed(1)} / {odds.total}
  </span>
);

const OptionText = ({ detail, name }: { detail: string; name: string }) => (
  <span className="grid min-w-0 flex-1">
    <span className="truncate font-medium">{name}</span>
    <span className="text-muted-foreground truncate tabular-nums">
      {detail}
    </span>
  </span>
);

export const SetupBar = ({
  dispatch,
  game,
  setup,
}: {
  dispatch: Dispatch<Action>;
  game: Game;
  setup: Setup;
}) => {
  const odds = useDifficultyOdds(game.difficulty, setup.age);
  // Clear-chance lookups are cheap: one pass per difficulty and per age is fine.
  const byDifficulty = useMemo(
    () =>
      DIFFICULTIES.map((difficulty) => difficultyOdds(difficulty, setup.age)),
    [setup.age]
  );
  const byAge = useMemo(
    () => AGES.map((age) => difficultyOdds(game.difficulty, age)),
    [game.difficulty]
  );

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-auto">
          <FieldLabel
            className="text-muted-foreground"
            htmlFor="negotiation-difficulty"
          >
            Difficulty
          </FieldLabel>
          <SearchCombobox<Difficulty>
            className="min-w-52"
            contentClassName="min-w-96"
            empty="No difficulty matches."
            id="negotiation-difficulty"
            items={DIFFICULTIES}
            label={difficultyName}
            onChange={(difficulty) => {
              if (difficulty.index !== setup.difficultyIndex) {
                dispatch({ index: difficulty.index, type: "difficulty" });
              }
            }}
            renderItem={(difficulty) => (
              <ComboboxItem
                className="items-center"
                key={difficulty.index}
                value={difficulty}
              >
                <OptionText
                  detail={difficultyDetails(difficulty)}
                  name={difficultyName(difficulty)}
                />
                <ClearsBadge odds={byDifficulty[difficulty.index] ?? odds} />
              </ComboboxItem>
            )}
            searchText={difficultySearch}
            value={DIFFICULTIES[setup.difficultyIndex] ?? null}
          />
        </Field>

        <Field className="w-auto">
          <FieldLabel
            className="text-muted-foreground"
            htmlFor="negotiation-age"
          >
            Your age
          </FieldLabel>
          <SearchCombobox<number>
            className="min-w-40"
            contentClassName="min-w-80"
            empty="No age matches."
            id="negotiation-age"
            items={AGES}
            label={ageName}
            onChange={(age) => {
              if (age !== setup.age) {
                dispatch({ age, type: "age" });
              }
            }}
            renderItem={(age) => (
              <ComboboxItem className="items-center" key={age} value={age}>
                <OptionText
                  detail={`Age ${age + 1} of ${AGE_COUNT}`}
                  name={ageName(age)}
                />
                <ClearsBadge odds={byAge[age] ?? odds} />
              </ComboboxItem>
            )}
            searchText={ageSearch}
            value={setup.age}
          />
        </Field>

        <Field className="w-auto">
          <FieldLabel
            className="text-muted-foreground"
            htmlFor="negotiation-encounter"
          >
            Negotiation
          </FieldLabel>
          <EncounterSelect
            encounterKey={setup.encounterKey}
            id="negotiation-encounter"
            odds={odds}
            onSelect={(key) => {
              dispatch({ key, type: "encounter" });
            }}
          />
        </Field>

        <Button
          onClick={() => {
            dispatch({ type: "new-game" });
          }}
          variant="outline"
        >
          New game
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        {odds.total} negotiations in this difficulty · about{" "}
        <strong className="text-foreground font-mono tabular-nums">
          {odds.expectedClears.toFixed(1)}
        </strong>{" "}
        cleared on average with best play, if wants are random.
      </p>
    </div>
  );
};
