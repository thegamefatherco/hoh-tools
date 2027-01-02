import { cityLabel } from "@hoh-tools/city-layout/label";
import {
  PRESET_NAME_MAX,
  presetFileName,
  presetName,
  serializePresetFile,
} from "@hoh-tools/city-layout/presets";
import type { Preset } from "@hoh-tools/city-layout/presets";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@hoh-tools/ui/components/dialog";
import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import { Input } from "@hoh-tools/ui/components/input";
import { downloadText } from "@hoh-tools/ui/lib/download";
import { Download, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";

import type { Presets } from "./use-presets";

interface Message {
  error: boolean;
  text: string;
}

const buildingCount = (setup: CitySetup): number =>
  setup.inv.reduce((total, row) => total + row.qty, 0);

const describePreset = (preset: Preset): string => {
  const count = buildingCount(preset.setup);
  const buildings = `${count} building${count === 1 ? "" : "s"}`;
  return preset.setup.result ? `${buildings} · with layout` : buildings;
};

const PresetRow = ({
  onDelete,
  onLoad,
  preset,
}: {
  onDelete: (preset: Preset) => void;
  onLoad: (preset: Preset) => void;
  preset: Preset;
}) => {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="border-border flex items-center gap-2 border-b py-1.5 last:border-b-0">
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-xs font-medium">{preset.name}</span>
        <span className="text-muted-foreground text-[11px]">
          {describePreset(preset)}
        </span>
      </div>
      <Button
        onClick={() => {
          onLoad(preset);
        }}
        size="xs"
      >
        Load
      </Button>
      <Button
        aria-label={`Export ${preset.name}`}
        onClick={() => {
          downloadText(presetFileName(preset), serializePresetFile(preset));
        }}
        size="icon-xs"
        title="Export as a file"
        variant="outline"
      >
        <Download aria-hidden />
      </Button>
      {confirming ? (
        <Button
          onBlur={() => {
            setConfirming(false);
          }}
          onClick={() => {
            onDelete(preset);
          }}
          size="xs"
          variant="destructive"
        >
          Delete?
        </Button>
      ) : (
        <Button
          aria-label={`Delete ${preset.name}`}
          onClick={() => {
            setConfirming(true);
          }}
          size="icon-xs"
          title="Delete"
          variant="ghost"
        >
          <Trash2 aria-hidden />
        </Button>
      )}
    </li>
  );
};

const PresetGroup = ({
  onDelete,
  onLoad,
  presets,
  title,
}: {
  onDelete: (preset: Preset) => void;
  onLoad: (preset: Preset) => void;
  presets: readonly Preset[];
  title: string;
}) => (
  <section className="grid gap-1">
    <h3 className="text-muted-foreground text-xs">{title}</h3>
    <ul className="grid">
      {presets.map((preset) => (
        <PresetRow
          key={preset.id}
          onDelete={onDelete}
          onLoad={onLoad}
          preset={preset}
        />
      ))}
    </ul>
  </section>
);

const byNewest = (left: Preset, right: Preset): number =>
  right.createdAt - left.createdAt;

export const PresetsDialog = ({
  city,
  onApply,
  presets,
  setup,
}: {
  /** The current city id. */
  city: string;
  onApply: (preset: Preset) => void;
  presets: Presets;
  setup: CitySetup;
}) => {
  const nameId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const here = presets.presets.filter((preset) => preset.city === city);
  const elsewhere = presets.presets.filter((preset) => preset.city !== city);
  const cities = [...new Set(elsewhere.map((preset) => preset.city))].toSorted(
    (left, right) => cityLabel(left).localeCompare(cityLabel(right))
  );

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = presetName(name);
    if (trimmed === null) {
      setMessage({ error: true, text: "Give the preset a name." });
      return;
    }
    const replaced = here.some(
      (preset) => preset.name.toLowerCase() === trimmed.toLowerCase()
    );
    presets.save(trimmed, city, setup);
    setName("");
    setMessage({
      error: false,
      text: replaced ? `Updated “${trimmed}”.` : `Saved “${trimmed}”.`,
    });
  };

  const readFile = async (
    event: ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const [file] = event.target.files ?? [];
    event.target.value = "";
    if (!file) {
      return;
    }
    const outcome = presets.importText(await file.text());
    if ("error" in outcome) {
      setMessage({
        error: true,
        text: `Could not import ${file.name}: ${outcome.error}`,
      });
      return;
    }
    const { preset } = outcome;
    setMessage({
      error: false,
      text: `Imported “${preset.name}” (${cityLabel(preset.city)}). Press Load to use it.`,
    });
  };

  const load = (preset: Preset): void => {
    onApply(preset);
    setOpen(false);
  };

  const remove = (preset: Preset): void => {
    presets.remove(preset.id);
    setMessage({ error: false, text: `Deleted “${preset.name}”.` });
  };

  const isEmpty = presets.presets.length === 0;

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setMessage(null);
        }
      }}
      open={open}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        Presets
      </DialogTrigger>
      <DialogContent className="max-h-[85svh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Presets</DialogTitle>
          <DialogDescription>
            Save this city's buildings, expansions, weights and layout under a
            name, and switch between them. Export a preset as a file to share
            it; others can import it here.
          </DialogDescription>
        </DialogHeader>
        <DialogBody contentClassName="grid gap-4">
          <form className="flex items-end gap-2" onSubmit={save}>
            <Field className="flex-1">
              <FieldLabel className="text-muted-foreground" htmlFor={nameId}>
                Save {cityLabel(city)} as
              </FieldLabel>
              <Input
                id={nameId}
                maxLength={PRESET_NAME_MAX}
                onChange={(event) => {
                  setName(event.target.value);
                }}
                placeholder="Preset name"
                value={name}
              />
            </Field>
            <Button type="submit">Save</Button>
          </form>
          {message ? (
            <p
              aria-live="polite"
              className={message.error ? "text-destructive text-xs" : "text-xs"}
            >
              {message.text}
            </p>
          ) : null}
          {isEmpty ? (
            <p className="text-muted-foreground text-xs">
              No presets yet. Save the current city or import a file.
            </p>
          ) : null}
          {here.length > 0 ? (
            <PresetGroup
              onDelete={remove}
              onLoad={load}
              presets={here.toSorted(byNewest)}
              title={cityLabel(city)}
            />
          ) : null}
          {cities.map((other) => (
            <PresetGroup
              key={other}
              onDelete={remove}
              onLoad={load}
              presets={elsewhere
                .filter((preset) => preset.city === other)
                .toSorted(byNewest)}
              title={cityLabel(other)}
            />
          ))}
        </DialogBody>
        <DialogFooter>
          <input
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              void readFile(event);
            }}
            ref={fileRef}
            type="file"
          />
          <Button
            onClick={() => {
              fileRef.current?.click();
            }}
            variant="outline"
          >
            Import a file…
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
