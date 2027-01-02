import {
  className as classLabel,
  colorName,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import {
  GUIDE_LIMITS,
  guideFileName,
  guideName,
  LINE_LISTS,
  MATCHUP_LISTS,
  serializeGuideFile,
} from "@hoh-tools/equipment/guides";
import type { BuildGuide } from "@hoh-tools/equipment/guides";
import { Button } from "@hoh-tools/ui/components/button";
import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import { Input } from "@hoh-tools/ui/components/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hoh-tools/ui/components/tabs";
import { Textarea } from "@hoh-tools/ui/components/textarea";
import { downloadText } from "@hoh-tools/ui/lib/download";
import { ArrowLeft, Download } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { LinesEditor } from "./guide-lines.tsx";
import { LoadoutsEditor } from "./guide-loadouts.tsx";
import { MatchupsEditor } from "./guide-matchups.tsx";
import { PantheonEditor } from "./guide-pantheon.tsx";
import { GuideRead } from "./guide-read.tsx";
import { RelicsEditor } from "./guide-relics.tsx";
import { GuideSection } from "./guide-section.tsx";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import type { GuideChange } from "./use-guides.ts";

const ICON_SIZE = 18;

export type GuideView = "edit" | "read";

const VIEWS: readonly { id: GuideView; label: string }[] = [
  { id: "read", label: "Read" },
  { id: "edit", label: "Edit" },
];

export const exportGuides = (guides: readonly BuildGuide[]): void => {
  downloadText(guideFileName(guides), serializeGuideFile(guides));
};

const GuideHeading = ({
  guide,
  onBack,
}: {
  guide: BuildGuide;
  onBack: () => void;
}) => {
  const hero = heroById(guide.heroId);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The build replaces the list: start at its top, wherever the list was scrolled to.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        aria-label="Back to builds"
        onClick={onBack}
        size="icon-sm"
        variant="ghost"
      >
        <ArrowLeft aria-hidden />
      </Button>
      <ElementIcon
        color={hero?.color ?? ""}
        size={ICON_SIZE}
        title={colorName(hero?.color ?? "")}
      />
      <h2
        className="text-base font-semibold outline-none"
        ref={headingRef}
        tabIndex={-1}
      >
        {heroName(guide.heroId)}
      </h2>
      <span className="text-muted-foreground flex items-center gap-1">
        <ClassIcon classId={hero?.class ?? ""} size={ICON_SIZE} />
        {classLabel(hero?.class ?? "")}
      </span>
      <span className="ml-auto flex items-center gap-2">
        <TabsList>
          {VIEWS.map(({ id, label }) => (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <Button
          onClick={() => {
            exportGuides([guide]);
          }}
          size="sm"
          title="Save this build as a file to share or keep"
          variant="outline"
        >
          <Download aria-hidden data-icon="inline-start" />
          Export
        </Button>
      </span>
    </div>
  );
};

const GuideEditor = ({
  guide,
  onChange,
}: {
  guide: BuildGuide;
  onChange: (change: GuideChange) => void;
}) => {
  const nameId = useId();
  return (
    <>
      <Field className="max-w-xl">
        <FieldLabel className="text-muted-foreground" htmlFor={nameId}>
          Build name
        </FieldLabel>
        <Input
          id={nameId}
          maxLength={GUIDE_LIMITS.name}
          onChange={(event) => {
            const { value } = event.target;
            onChange((current) => ({ ...current, name: value }));
          }}
          placeholder="Untitled build"
          value={guide.name}
        />
      </Field>
      <LoadoutsEditor guide={guide} onChange={onChange} />
      <RelicsEditor guide={guide} onChange={onChange} />
      <PantheonEditor guide={guide} onChange={onChange} />
      <div className="grid gap-4 @3xl:grid-cols-3">
        {MATCHUP_LISTS.map((list) => (
          <MatchupsEditor
            guide={guide}
            key={list}
            list={list}
            onChange={onChange}
          />
        ))}
      </div>
      <div className="grid gap-4 @3xl:grid-cols-2">
        {LINE_LISTS.map((list) => (
          <LinesEditor
            guide={guide}
            key={list}
            list={list}
            onChange={onChange}
          />
        ))}
      </div>
      <GuideSection title="Guide">
        <Textarea
          aria-label="Guide"
          className="min-h-32"
          maxLength={GUIDE_LIMITS.notes}
          onChange={(event) => {
            const { value } = event.target;
            onChange((current) => ({ ...current, notes: value }));
          }}
          placeholder="How to play this hero: team, timing, what to level first…"
          value={guide.notes}
        />
      </GuideSection>
    </>
  );
};

/** One build, to read or to edit. Edits are saved as they are made. */
export const GuidePage = ({
  guide,
  onBack,
  onChange,
  onViewChange,
  view,
}: {
  guide: BuildGuide;
  onBack: () => void;
  onChange: (change: GuideChange) => void;
  onViewChange: (view: GuideView) => void;
  view: GuideView;
}) => (
  <Tabs
    className="gap-4"
    onValueChange={(next: GuideView) => {
      onViewChange(next);
    }}
    value={view}
  >
    <GuideHeading guide={guide} onBack={onBack} />
    <TabsContent className="flex flex-col gap-4 text-xs" value="read">
      <h3 className="text-sm font-medium break-words">{guideName(guide)}</h3>
      <GuideRead guide={guide} />
    </TabsContent>
    <TabsContent className="flex flex-col gap-4 text-xs" value="edit">
      <GuideEditor guide={guide} onChange={onChange} />
    </TabsContent>
  </Tabs>
);
