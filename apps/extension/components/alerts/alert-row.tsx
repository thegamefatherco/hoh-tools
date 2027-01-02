import { BUILDING_DATA } from "@hoh-tools/gamedata/buildings";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@hoh-tools/ui/components/field";
import { Label } from "@hoh-tools/ui/components/label";
import { Switch } from "@hoh-tools/ui/components/switch";
import { BellRing, ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import type { AlertDefinition } from "@/lib/alerts/alert-definitions";
import { testAlert } from "@/lib/alerts/deliver";
import { resolveRule, sampleValues } from "@/lib/alerts/settings";
import type { AlertSettings } from "@/lib/alerts/settings";
import type { SoundLibrary } from "@/lib/alerts/sound-library";

import { changeRule } from "./change-settings";
import { SoundField } from "./sound-field";
import { TextFields } from "./text-fields";
import { toggled } from "./toggled";
import { WhenField, whenLabel } from "./when-field";

const PRODUCERS = Object.entries(BUILDING_DATA.producers).toSorted(
  ([, left], [, right]) => left.localeCompare(right)
);

/** What an alert at the end is called: "When it finishes", "When full". */
export const atTheEnd = ({ group }: Pick<AlertDefinition, "group">): string =>
  group === "resources" ? "When full" : "When it finishes";

/** "15 min before · without Farms, Homes · own text"; null when nothing differs from the defaults. */
const summaryOf = (
  definition: AlertDefinition,
  settings: AlertSettings
): string | null => {
  const { message, mutedTypes, title, when } = resolveRule(
    settings,
    definition.id
  );
  const isAtTheEnd = when.kind === "before" && when.minutes === 0;
  const muted = PRODUCERS.filter(([type]) => mutedTypes.includes(type));
  const parts = [
    ...(isAtTheEnd ? [] : [whenLabel(when, atTheEnd(definition))]),
    ...(muted.length === 0
      ? []
      : [`without ${muted.map(([, name]) => name).join(", ")}`]),
    ...(title === definition.title && message === definition.message
      ? []
      : ["own text"]),
  ];
  return parts.length === 0 ? null : parts.join(" · ");
};

const BuildingTypes = ({
  muted,
  onChange,
}: {
  muted: readonly string[];
  onChange: (type: string, isMuted: boolean) => void;
}) => {
  const id = useId();
  return (
    <FieldSet>
      <FieldLegend className="text-muted-foreground" variant="label">
        Buildings
      </FieldLegend>
      <FieldGroup className="grid grid-cols-2 gap-2">
        {PRODUCERS.map(([type, name]) => (
          <Field key={type} orientation="horizontal">
            <Checkbox
              checked={!muted.includes(type)}
              id={`${id}-${type}`}
              onCheckedChange={(isOn) => {
                onChange(type, !isOn);
              }}
            />
            <FieldLabel htmlFor={`${id}-${type}`}>{name}</FieldLabel>
          </Field>
        ))}
      </FieldGroup>
    </FieldSet>
  );
};

/** The operating system can hide notifications without telling the extension. */
const TestButton = ({ id }: { id: string }) => {
  const [message, setMessage] = useState<string | null>(null);
  const send = async (): Promise<void> => {
    try {
      await testAlert(id);
      setMessage(
        "Sent. If you don't see it, allow notifications from your browser in your system settings."
      );
    } catch (error) {
      console.error("[hoh-tools] Could not test an alert", error);
      setMessage("The browser could not show it.");
    }
  };
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        onClick={() => {
          void send();
        }}
        size="sm"
        variant="outline"
      >
        <BellRing aria-hidden data-icon="inline-start" />
        Test this alert
      </Button>
      <p aria-live="polite" className="text-muted-foreground">
        {message}
      </p>
    </div>
  );
};

/** Everything about one alert in one place, with a way to see it. */
const AlertEditor = ({
  definition,
  settings,
  sounds,
}: {
  definition: AlertDefinition;
  settings: AlertSettings;
  sounds: SoundLibrary;
}) => {
  const { group, hasBuildingTypes, id, label, limit, timing } = definition;
  const own = settings.rules[id] ?? {};
  const shared = settings.groups[group] ?? {};
  const rule = resolveRule(settings, id);
  const end = atTheEnd(definition);
  return (
    <FieldGroup className="gap-4 border-t p-3 text-xs">
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        {(timing === "amount" || timing === "before") && (
          <WhenField
            atTheEnd={end}
            inherited={whenLabel(
              shared.when ?? { kind: "before", minutes: 0 },
              end
            )}
            {...(timing === "amount" && limit !== undefined && { limit })}
            onChange={(when) => {
              void changeRule(id, { when });
            }}
            when={own.when}
          />
        )}
        <SoundField
          description={label}
          inherited={{ soundId: shared.soundId }}
          onChange={(soundId) => {
            void changeRule(id, { soundId });
          }}
          soundId={own.soundId}
          sounds={sounds}
        />
      </div>
      {hasBuildingTypes === true && (
        <BuildingTypes
          muted={rule.mutedTypes}
          onChange={(type, isMuted) => {
            void changeRule(id, {
              mutedTypes: toggled(rule.mutedTypes, type, isMuted),
            });
          }}
        />
      )}
      <TextFields
        definition={definition}
        onChange={(text) => {
          void changeRule(id, text);
        }}
        rule={rule}
        values={sampleValues(settings, id)}
      />
      <TestButton id={id} />
    </FieldGroup>
  );
};

export const AlertRow = ({
  definition,
  settings,
  sounds,
}: {
  definition: AlertDefinition;
  settings: AlertSettings;
  sounds: SoundLibrary;
}) => {
  const checkboxId = useId();
  const { id, label, timing } = definition;
  const summary = summaryOf(definition, settings);
  return (
    <li className="border">
      <Collapsible>
        <div className="flex items-center gap-2 p-2">
          {/* Event alerts are picked one by one, in the calendar. */}
          {timing !== "own" && (
            <Switch
              checked={resolveRule(settings, id).isOn}
              id={checkboxId}
              onCheckedChange={(isOn) => {
                void changeRule(id, { isOn });
              }}
            />
          )}
          <span className="grid min-w-0 flex-1 gap-0.5">
            {timing === "own" ? (
              <span className="text-xs">{label}</span>
            ) : (
              <Label htmlFor={checkboxId}>{label}</Label>
            )}
            {summary !== null && (
              <span className="text-muted-foreground text-xs">{summary}</span>
            )}
          </span>
          <CollapsibleTrigger
            render={
              <Button
                aria-label={`Customize: ${label}`}
                className="group"
                size="icon-sm"
                title="Customize"
                variant="ghost"
              />
            }
          >
            <ChevronDown
              aria-hidden
              className="transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
            />
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <AlertEditor
            definition={definition}
            settings={settings}
            sounds={sounds}
          />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
};
