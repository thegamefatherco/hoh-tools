import { Button } from "@hoh-tools/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import type {
  AlertDefinition,
  AlertGroupId,
} from "@/lib/alerts/alert-definitions";
import { resolveRule } from "@/lib/alerts/settings";
import type { AlertSettings } from "@/lib/alerts/settings";
import type { SoundLibrary } from "@/lib/alerts/sound-library";

import { AlertRow, atTheEnd } from "./alert-row";
import { changeGroup, turnAll } from "./change-settings";
import { SoundField } from "./sound-field";
import { WhenField } from "./when-field";

/** What counts for every alert of the group that has no choice of its own. */
const GroupDefaults = ({
  hasTiming,
  id,
  label,
  settings,
  sounds,
}: {
  hasTiming: boolean;
  id: AlertGroupId;
  label: string;
  settings: AlertSettings;
  sounds: SoundLibrary;
}) => {
  const { soundId, when } = settings.groups[id] ?? {};
  return (
    <Collapsible className="text-xs">
      <CollapsibleTrigger className="group text-muted-foreground hover:text-foreground flex items-center gap-1 outline-none focus-visible:underline">
        Defaults for all
        <ChevronDown
          aria-hidden
          className="size-4 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-wrap gap-x-4 gap-y-3 pt-2">
        {hasTiming && (
          <WhenField
            atTheEnd={atTheEnd({ group: id })}
            onChange={(next) => {
              void changeGroup(id, { when: next });
            }}
            when={when}
          />
        )}
        <SoundField
          description={`all ${label.toLowerCase()}`}
          onChange={(next) => {
            void changeGroup(id, { soundId: next });
          }}
          soundId={soundId}
          sounds={sounds}
        />
      </CollapsibleContent>
    </Collapsible>
  );
};

/** Alerts that are alike, under what they have in common. */
const AlertSection = ({
  definitions,
  label,
  settings,
  sounds,
}: {
  definitions: readonly AlertDefinition[];
  label: string | undefined;
  settings: AlertSettings;
  sounds: SoundLibrary;
}) => {
  const headingId = useId();
  return (
    <div className="flex flex-col gap-2">
      {label !== undefined && (
        <h3 className="text-muted-foreground text-xs" id={headingId}>
          {label}
        </h3>
      )}
      <ul
        aria-labelledby={label === undefined ? undefined : headingId}
        className="flex flex-col gap-2"
      >
        {definitions.map((definition) => (
          <AlertRow
            definition={definition}
            key={definition.id}
            settings={settings}
            sounds={sounds}
          />
        ))}
      </ul>
    </div>
  );
};

/** The alerts of one group, with the rest of what belongs to it below. */
export const AlertGroup = ({
  children,
  definitions,
  id,
  label,
  more,
  settings,
  sounds,
}: {
  children?: ReactNode;
  definitions: readonly AlertDefinition[];
  id: AlertGroupId;
  label: string;
  /** Alerts that are only listed when the player asks for them. */
  more?: readonly AlertDefinition[];
  settings: AlertSettings;
  sounds: SoundLibrary;
}) => {
  const headingId = useId();
  const [showsMore, setShowsMore] = useState(false);
  const hidden = showsMore ? [] : (more ?? []);
  const shown = showsMore ? [...definitions, ...(more ?? [])] : definitions;
  const switchable = shown.filter(({ timing }) => timing !== "own");
  const isAllOn =
    switchable.length > 0 &&
    switchable.every((entry) => resolveRule(settings, entry.id).isOn);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex min-h-7 items-center gap-2">
        <h2 className="flex-1 text-xs font-medium" id={headingId}>
          {label}
        </h2>
        {switchable.length > 0 && (
          <Button
            onClick={() => {
              void turnAll(switchable, !isAllOn);
            }}
            size="sm"
            variant="ghost"
          >
            {isAllOn ? "Turn all off" : "Turn all on"}
          </Button>
        )}
      </div>
      <GroupDefaults
        hasTiming={definitions.some(
          ({ timing }) => timing === "amount" || timing === "before"
        )}
        id={id}
        label={label}
        settings={settings}
        sounds={sounds}
      />
      <div className="flex flex-col gap-3">
        {[...Map.groupBy(shown, ({ section }) => section)].map(
          ([section, alike]) => (
            <AlertSection
              definitions={alike}
              key={section ?? id}
              label={section}
              settings={settings}
              sounds={sounds}
            />
          )
        )}
      </div>
      {hidden.length > 0 && (
        <Button
          className="self-start"
          onClick={() => {
            setShowsMore(true);
          }}
          size="sm"
          variant="outline"
        >
          Show {hidden.length} more
        </Button>
      )}
      {children}
    </section>
  );
};
