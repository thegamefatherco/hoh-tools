import { categoryName, compareCategories } from "@hoh-tools/city-layout/data";
import type { EngineInput } from "@hoh-tools/city-layout/input";
import { weightOf } from "@hoh-tools/city-layout/input";
import { INTENSITIES, SEARCH_SECONDS } from "@hoh-tools/city-layout/setup";
import type { CitySetup, Options } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import { Input } from "@hoh-tools/ui/components/input";
import { Progress } from "@hoh-tools/ui/components/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hoh-tools/ui/components/select";
import { useId } from "react";
import type { Dispatch } from "react";

import { categoryColor } from "./colors";
import { intensityHint, intensityLabel } from "./intensity";
import { Field, PanelSection } from "./panel-section";
import { setWeight } from "./state";
import type { Action } from "./state";
import type { RunState } from "./use-city-layout";

const PERCENT = 100;
const SECONDS_PER_MINUTE = 60;

const secondsLabel = (seconds: number): string =>
  seconds >= SECONDS_PER_MINUTE * 2
    ? `${seconds / SECONDS_PER_MINUTE} min`
    : `${seconds} s`;

interface Choice<T extends string | number> {
  label: string;
  value: T;
}

const MODEL_CHOICES: Choice<Options["model"]>[] = [
  { label: "Tiered (⅓ / ⅔ / full)", value: "tiered" },
  { label: "Linear up to max", value: "linear" },
];
const AREA_CHOICES: Choice<Options["areaRule"]>[] = [
  { label: "touches the area", value: "overlap" },
  { label: "is fully inside it", value: "inside" },
];
const SECONDS_CHOICES: Choice<number>[] = SEARCH_SECONDS.map((value) => ({
  label: secondsLabel(value),
  value,
}));
const INTENSITY_CHOICES: Choice<Options["intensity"]>[] = INTENSITIES.map(
  (value) => ({ label: intensityLabel(value), value })
);
const hasWebGpu = (): boolean =>
  typeof navigator !== "undefined" && "gpu" in navigator;
const ROTATION_CHOICES: Choice<Options["rotate"]>[] = [
  { label: "Keep", value: 0 },
  { label: "Allow 90°", value: 1 },
];

const ChoiceSelect = <T extends string | number>({
  choices,
  id,
  label,
  onChange,
  value,
}: {
  choices: (Choice<T> & { disabled?: boolean })[];
  id: string;
  label: string;
  onChange: (value: T) => void;
  value: T;
}) => (
  <Field id={id} label={label}>
    <Select
      onValueChange={(next) => {
        if (next !== null) {
          onChange(next as T);
        }
      }}
      value={value}
    >
      <SelectTrigger className="w-full" id={id}>
        <SelectValue>
          {(current: T) =>
            choices.find((choice) => choice.value === current)?.label
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {choices.map((choice) => (
          <SelectItem
            disabled={choice.disabled}
            key={choice.value}
            value={choice.value}
          >
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </Field>
);

/** Weights, model options and the run controls. */
export const ObjectivePanel = ({
  canContinue,
  dispatch,
  input,
  inventoryCount,
  onStart,
  onStop,
  options,
  run,
  setup,
}: {
  canContinue: boolean;
  dispatch: Dispatch<Action>;
  input: EngineInput;
  /** Buildings off the map, waiting in the inventory. */
  inventoryCount: number;
  onStart: (warm: boolean) => void;
  onStop: () => void;
  options: Options;
  run: RunState;
  setup: CitySetup;
}) => {
  const baseId = useId();
  const categories = Object.keys(input.norm).toSorted(compareCategories);
  const setOption = (change: Partial<Options>): void => {
    dispatch({ options: change, type: "options" });
  };
  const percent = Math.round(run.fraction * PERCENT);
  let status = run.message;
  if (run.running) {
    status = `Searching… ${percent}% · ${run.where}`;
  }
  const gpuAvailable = hasWebGpu();
  const backendChoices: (Choice<Options["backend"]> & {
    disabled?: boolean;
  })[] = [
    { label: "CPU", value: "cpu" },
    {
      disabled: !gpuAvailable,
      label: gpuAvailable ? "GPU (experimental)" : "GPU (needs WebGPU)",
      value: "gpu",
    },
  ];

  return (
    <PanelSection title="Objective & model">
      <p className="text-muted-foreground text-xs/relaxed">
        Each resource scores as the share of its maximum possible culture bonus
        captured × its weight. Weight 0 = ignore.
      </p>
      {categories.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          Add buildings that benefit from culture to see their resources here.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {categories.map((category) => (
            <Field
              id={`${baseId}-weight-${category}`}
              key={category}
              label={
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: categoryColor(category) }}
                  />
                  {categoryName(category)}
                </span>
              }
            >
              <Input
                id={`${baseId}-weight-${category}`}
                inputMode="decimal"
                min={0}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  dispatch({
                    type: "update-city",
                    update: setWeight(
                      category,
                      Number.isFinite(value) ? value : 0
                    ),
                  });
                }}
                step={0.5}
                type="number"
                value={weightOf(setup.weights, category)}
              />
            </Field>
          ))}
        </div>
      )}
      <ChoiceSelect
        choices={MODEL_CHOICES}
        id={`${baseId}-model`}
        label="Happiness → bonus"
        onChange={(model) => {
          setOption({ model });
        }}
        value={options.model}
      />
      <ChoiceSelect
        choices={AREA_CHOICES}
        id={`${baseId}-area`}
        label="City culture areas count when a building"
        onChange={(areaRule) => {
          setOption({ areaRule });
        }}
        value={options.areaRule}
      />
      <div className="grid grid-cols-2 gap-2">
        <ChoiceSelect
          choices={SECONDS_CHOICES}
          id={`${baseId}-seconds`}
          label="Search time"
          onChange={(seconds) => {
            setOption({ seconds });
          }}
          value={options.seconds}
        />
        <ChoiceSelect
          choices={ROTATION_CHOICES}
          id={`${baseId}-rotate`}
          label="Rotation"
          onChange={(rotate) => {
            setOption({ rotate });
          }}
          value={options.rotate}
        />
        <ChoiceSelect
          choices={INTENSITY_CHOICES}
          id={`${baseId}-intensity`}
          label="Intensity"
          onChange={(intensity) => {
            setOption({ intensity });
          }}
          value={options.intensity}
        />
        <ChoiceSelect
          choices={backendChoices}
          id={`${baseId}-backend`}
          label="Compute"
          onChange={(backend) => {
            setOption({ backend });
          }}
          value={options.backend}
        />
      </div>
      <p className="text-muted-foreground text-xs/relaxed">
        {intensityHint(options.intensity, options.backend)} Lower intensity runs
        cooler and quieter but finds a little less in the same search time.
        {options.backend === "gpu" &&
          " The GPU search is experimental: it may slow the game tab on weaker GPUs, and falls back to the CPU when WebGPU is unavailable."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={run.running}
          onClick={() => {
            onStart(false);
          }}
        >
          Optimize
        </Button>
        <Button
          disabled={run.running || !canContinue}
          onClick={() => {
            onStart(true);
          }}
          title="Start from the layout on the map: pins stay, the inventory gets placed"
          variant="outline"
        >
          Continue
        </Button>
        <Button disabled={!run.running} onClick={onStop} variant="outline">
          Stop
        </Button>
      </div>
      {inventoryCount > 0 && canContinue && !run.running ? (
        <p className="text-muted-foreground text-xs">
          <strong className="text-foreground">Continue</strong> places the{" "}
          {inventoryCount} building{inventoryCount === 1 ? "" : "s"} in the
          inventory and keeps pinned buildings where they are.
        </p>
      ) : null}
      <Progress aria-label="Search progress" value={percent} />
      <p aria-live="polite" className="text-muted-foreground min-h-4 text-xs">
        {status}
      </p>
    </PanelSection>
  );
};
