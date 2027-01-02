import {
  BATTLE_KINDS,
  DIFFICULTIES,
  STAGES,
  stageById,
  stageLabel,
} from "@hoh-tools/battles/data";
import type { Difficulty, Stage } from "@hoh-tools/battles/data";
import { colorName } from "@hoh-tools/equipment/data";
import {
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
} from "@hoh-tools/ui/components/combobox";
import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import {
  VirtualCombobox,
  VirtualComboboxList,
} from "@hoh-tools/ui/components/virtual-combobox";
import type { VirtualOptionProps } from "@hoh-tools/ui/components/virtual-combobox";
import { useDeferredValue, useId, useMemo, useState } from "react";

import { OBJECTIVE_SHORT, stagePreview } from "./battle-preview.ts";
import { Segmented, TYPED_REASONS } from "./controls.tsx";
import { ElementIcon } from "./icons.tsx";
import { matchesSearch } from "./team-model.ts";

/** About the height of an option, before it is measured. */
const OPTION_HEIGHT = 48;
const COLOR_ICON_SIZE = 14;

const KIND_LABELS = new Map(BATTLE_KINDS.map((kind) => [kind.id, kind.label]));

/** Base UI reads grouped items from `items`. */
interface StageGroup {
  items: Stage[];
  value: string;
}

const searchText = (stage: Stage): string =>
  `${KIND_LABELS.get(stage.kind) ?? ""} ${stageLabel(stage)} ${stage.id}`;

const stageIdOf = (stage: Stage): string => stage.id;

/** Matches grouped by heading. */
const groupStages = (query: string): StageGroup[] => {
  const matches = STAGES.filter((stage) =>
    matchesSearch(searchText(stage), query)
  );
  const groups = new Map<string, Stage[]>();
  for (const stage of matches) {
    const heading = stage.group;
    const list = groups.get(heading) ?? [];
    list.push(stage);
    groups.set(heading, list);
  }
  return [...groups].map(([value, items]) => ({ items, value }));
};

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** Objective, lanes, waves and enemy levels: what the stage's Normal battle looks like. */
const previewText = (stage: Stage): string => {
  const preview = stagePreview(stage);
  if (preview === null) {
    return "";
  }
  const parts = [OBJECTIVE_SHORT[preview.objective]];
  if (preview.lanes > 1) {
    parts.push(plural(preview.lanes, "lane"));
  }
  parts.push(plural(preview.waves, "wave"));
  if (preview.levels !== null) {
    const [low, high] = preview.levels;
    parts.push(low === high ? `Lv ${low}` : `Lv ${low}–${high}`);
  }
  if (preview.weaknesses.length > 0) {
    parts.push(`weak to ${preview.weaknesses.join(", ")}`);
  }
  return parts.join(" · ");
};

const StageOption = ({
  optionProps,
  stage,
}: {
  optionProps: VirtualOptionProps;
  stage: Stage;
}) => {
  const preview = stagePreview(stage);
  return (
    <ComboboxItem className="items-center" value={stage} {...optionProps}>
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{stage.label}</span>
        <span className="text-muted-foreground truncate tabular-nums">
          {previewText(stage)}
        </span>
      </span>
      {preview !== null && preview.colors.length > 0 && (
        <span className="flex shrink-0 items-center gap-0.5">
          {preview.colors.map((color) => (
            <ElementIcon
              color={color}
              key={color}
              size={COLOR_ICON_SIZE}
              title={colorName(color)}
            />
          ))}
        </span>
      )}
      {preview?.boss === true && (
        <span className="bg-destructive/15 text-destructive shrink-0 px-1.5 font-medium">
          Boss
        </span>
      )}
      {preview?.hard === true && (
        <span className="bg-muted shrink-0 px-1.5" title="Has a Hard battle">
          Hard
        </span>
      )}
    </ComboboxItem>
  );
};

const DIFFICULTY_OPTIONS = DIFFICULTIES.map((difficulty) => ({
  id: difficulty,
  label: difficulty,
}));

/** Pick a stage by searching its name; campaign stages also get Normal / Hard. */
export const BattlePicker = ({
  difficulty,
  label = "Battle",
  onDifficultyChange,
  onStageChange,
  placeholder = "Search: panganea 7-6, troy 3, tesla red 10, rookie stage 2…",
  stageId,
}: {
  difficulty: Difficulty;
  label?: string;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onStageChange: (stageId: string | null) => void;
  /** Shown while no battle is picked. */
  placeholder?: string;
  stageId: string | null;
}) => {
  const inputId = useId();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const groups = useMemo(() => groupStages(deferredSearch), [deferredSearch]);
  const stage = stageId === null ? undefined : stageById(stageId);
  const hasHard =
    stage?.battles.Hard !== undefined &&
    stage.battles.Hard !== stage.battles.Normal;
  const hasDifficulties =
    stage?.kind === "campaign" && stage.battles.Hard !== undefined;

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field className="min-w-64 flex-1">
        <FieldLabel className="text-muted-foreground" htmlFor={inputId}>
          {label}
        </FieldLabel>
        <VirtualCombobox<Stage>
          autoHighlight
          filter={null}
          inputValue={search}
          isItemEqualToValue={(item, value) => item.id === value.id}
          itemToStringLabel={stageLabel}
          items={groups}
          onInputValueChange={(value, details) => {
            if (TYPED_REASONS.has(details.reason)) {
              setSearch(value);
            }
          }}
          onValueChange={(value) => {
            setSearch("");
            onStageChange(value?.id ?? null);
          }}
          value={stage ?? null}
        >
          <ComboboxInput
            className="w-full"
            id={inputId}
            placeholder={stage === undefined ? placeholder : stageLabel(stage)}
            showClear={search !== ""}
          />
          <ComboboxContent className="min-w-96">
            <ComboboxEmpty>No battles match.</ComboboxEmpty>
            <VirtualComboboxList
              estimateItemHeight={OPTION_HEIGHT}
              getKey={stageIdOf}
              renderItem={(entry: Stage, optionProps) => (
                <StageOption optionProps={optionProps} stage={entry} />
              )}
            />
          </ComboboxContent>
        </VirtualCombobox>
      </Field>
      {hasDifficulties && (
        <Segmented
          label="Difficulty"
          onChange={onDifficultyChange}
          options={DIFFICULTY_OPTIONS.map((option) => ({
            ...option,
            description:
              option.id === "Hard" && !hasHard
                ? "Same enemies as Normal in the game data"
                : undefined,
          }))}
          value={difficulty}
        />
      )}
    </div>
  );
};
