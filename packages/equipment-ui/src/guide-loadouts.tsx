import {
  attributeName,
  GROUPS,
  setById,
  slotAttributes,
  SLOT_IDS,
  slotName,
} from "@hoh-tools/equipment/data";
import {
  copyLoadout,
  createLoadout,
  GUIDE_LIMITS,
  setSlotTarget,
  slotTarget,
} from "@hoh-tools/equipment/guides";
import type {
  BuildGuide,
  Loadout,
  SlotTarget,
} from "@hoh-tools/equipment/guides";
import { Button } from "@hoh-tools/ui/components/button";
import { Input } from "@hoh-tools/ui/components/input";
import { Toggle } from "@hoh-tools/ui/components/toggle";
import { Copy, Plus } from "lucide-react";

import { ConfirmButton } from "./confirm-button.tsx";
import { toggle } from "./filters.ts";
import { CommentInput, GuideSection } from "./guide-section.tsx";
import { AttributeIcon, SlotIcon } from "./icons.tsx";
import { SetPicker } from "./set-picker.tsx";
import type { GuideChange } from "./use-guides.ts";

const SLOT_ICON_SIZE = 18;
const STAT_ICON_SIZE = 14;

/** Stats to tap in order of importance; each picked one shows its place. */
const RankedStats = ({
  label,
  onChange,
  options,
  title,
  value,
}: {
  label: string;
  onChange: (attributes: string[]) => void;
  options: readonly string[];
  title: string;
  value: readonly string[];
}) => (
  <div aria-label={label} className="flex flex-col gap-1" role="group">
    <span className="text-muted-foreground">{title}</span>
    <span className="flex flex-wrap gap-1">
      {options.map((attr) => {
        const place = value.indexOf(attr) + 1;
        return (
          <Toggle
            aria-label={
              place === 0
                ? attributeName(attr)
                : `${attributeName(attr)}, number ${place}`
            }
            className="data-pressed:border-primary data-pressed:bg-primary/15 px-1.5"
            key={attr}
            onPressedChange={() => {
              onChange(toggle(value, attr));
            }}
            pressed={place > 0}
            size="sm"
            variant="outline"
          >
            {place > 0 && (
              <span className="font-semibold tabular-nums">{place}</span>
            )}
            <AttributeIcon attr={attr} size={STAT_ICON_SIZE} />
            {attributeName(attr)}
          </Toggle>
        );
      })}
    </span>
  </div>
);

const SlotEditor = ({
  onChange,
  slot,
  target,
}: {
  onChange: (target: SlotTarget) => void;
  slot: string;
  target: SlotTarget;
}) => {
  const { main, sub } = slotAttributes(slot);
  const [onlyMain, ...otherMains] = main;
  return (
    <li className="border-border flex min-w-0 flex-col gap-2 border p-2">
      <span className="flex items-center gap-2 font-medium">
        <SlotIcon size={SLOT_ICON_SIZE} slot={slot} />
        {slotName(slot)}
      </span>
      {onlyMain !== undefined && otherMains.length === 0 ? (
        <span className="text-muted-foreground">
          Main stat: always {attributeName(onlyMain)}
        </span>
      ) : (
        <RankedStats
          label={`${slotName(slot)} main stats`}
          onChange={(next) => {
            onChange({ ...target, main: next });
          }}
          options={main}
          title="Main stat"
          value={target.main}
        />
      )}
      <RankedStats
        label={`${slotName(slot)} sub stats`}
        onChange={(subs) => {
          onChange({ ...target, subs });
        }}
        options={sub}
        title="Sub stats"
        value={target.subs}
      />
    </li>
  );
};

const inGroup = (group: string) => (set: string) =>
  setById(set)?.group === group;

const LoadoutEditor = ({
  canCopy,
  loadout,
  onChange,
  onCopy,
  onRemove,
}: {
  canCopy: boolean;
  loadout: Loadout;
  onChange: (change: (loadout: Loadout) => Loadout) => void;
  onCopy: () => void;
  onRemove: () => void;
}) => {
  const name = loadout.name.trim() === "" ? "this loadout" : loadout.name;
  return (
    <li>
      <div
        aria-label={name}
        className="border-border flex flex-col gap-3 border p-3"
        role="group"
      >
        <div className="flex items-center gap-1">
          <Input
            aria-label="Loadout name"
            className="max-w-64 font-medium"
            maxLength={GUIDE_LIMITS.name}
            onChange={(event) => {
              const { value } = event.target;
              onChange((current) => ({ ...current, name: value }));
            }}
            placeholder="Loadout name"
            value={loadout.name}
          />
          <span className="ml-auto flex items-center gap-1">
            <Button
              aria-label={`Duplicate ${name}`}
              disabled={!canCopy}
              onClick={onCopy}
              size="icon-sm"
              title="Duplicate"
              variant="ghost"
            >
              <Copy aria-hidden />
            </Button>
            <ConfirmButton label={`Delete ${name}`} onConfirm={onRemove} />
          </span>
        </div>
        <div className="grid gap-3 @xl:grid-cols-2">
          {[...GROUPS.keys()].map((group) => (
            <div className="flex min-w-0 flex-col gap-1" key={group}>
              <span className="text-muted-foreground">
                {group} sets, best first
              </span>
              <SetPicker
                group={group}
                label={`${group} sets`}
                onChange={(sets) => {
                  onChange((current) => ({
                    ...current,
                    sets: [
                      ...current.sets.filter((set) => !inGroup(group)(set)),
                      ...sets,
                    ],
                  }));
                }}
                placeholder="Any set"
                value={loadout.sets.filter(inGroup(group))}
              />
            </div>
          ))}
        </div>
        <p className="text-muted-foreground">
          Tap stats in order of importance. Tap one again to remove it.
        </p>
        <ul className="grid gap-2 @xl:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-5">
          {SLOT_IDS.map((slot) => (
            <SlotEditor
              key={slot}
              onChange={(target) => {
                onChange((current) => setSlotTarget(current, slot, target));
              }}
              slot={slot}
              target={slotTarget(loadout, slot)}
            />
          ))}
        </ul>
        <CommentInput
          label="Loadout comment"
          onChange={(note) => {
            onChange((current) => ({ ...current, note }));
          }}
          value={loadout.note}
        />
      </div>
    </li>
  );
};

/** "Loadout 2", or the next number that isn't taken. */
const nextName = (loadouts: readonly Loadout[]): string => {
  const names = new Set(loadouts.map(({ name }) => name));
  let number = loadouts.length + 1;
  while (names.has(`Loadout ${number}`)) {
    number += 1;
  }
  return `Loadout ${number}`;
};

/** The ideal sets and stats, in one or more named loadouts. */
export const LoadoutsEditor = ({
  guide,
  onChange,
}: {
  guide: BuildGuide;
  onChange: (change: GuideChange) => void;
}) => {
  const { loadouts } = guide;
  const hasRoom = loadouts.length < GUIDE_LIMITS.loadouts;
  const add = (loadout: Loadout): void => {
    onChange((current) => ({
      ...current,
      loadouts: [...current.loadouts, loadout],
    }));
  };
  return (
    <GuideSection
      actions={
        <Button
          disabled={!hasRoom}
          onClick={() => {
            add(createLoadout(nextName(loadouts)));
          }}
          size="sm"
          variant="outline"
        >
          <Plus aria-hidden data-icon="inline-start" />
          Add loadout
        </Button>
      }
      title="Loadouts"
    >
      {loadouts.length === 0 && (
        <p className="text-muted-foreground">
          No loadouts. Add one to set the ideal sets and stats.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {loadouts.map((loadout) => (
          <LoadoutEditor
            canCopy={hasRoom}
            key={loadout.id}
            loadout={loadout}
            onChange={(change) => {
              onChange((current) => ({
                ...current,
                loadouts: current.loadouts.map((entry) =>
                  entry.id === loadout.id ? change(entry) : entry
                ),
              }));
            }}
            onCopy={() => {
              add(copyLoadout(loadout));
            }}
            onRemove={() => {
              onChange((current) => ({
                ...current,
                loadouts: current.loadouts.filter(
                  ({ id }) => id !== loadout.id
                ),
              }));
            }}
          />
        ))}
      </ul>
    </GuideSection>
  );
};
