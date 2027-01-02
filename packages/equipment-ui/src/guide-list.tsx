import {
  className as classLabel,
  colorName,
  heroById,
  HEROES,
  heroName,
} from "@hoh-tools/equipment/data";
import {
  copyGuide,
  createGuide,
  guideName,
  parseGuideFile,
} from "@hoh-tools/equipment/guides";
import type { BuildGuide } from "@hoh-tools/equipment/guides";
import type { OwnedHero } from "@hoh-tools/equipment/model";
import { relicById, relicStepLabel } from "@hoh-tools/equipment/relics";
import { Alert, AlertTitle } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";
import { Copy, Download, Plus, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { ChangeEvent } from "react";

import { ConfirmButton } from "./confirm-button.tsx";
import { timeAgo } from "./format.ts";
import { exportGuides } from "./guide-page.tsx";
import { HeroCombobox } from "./hero-combobox.tsx";
import { ClassIcon, ElementIcon, RelicIcon } from "./icons.tsx";

const ICON_SIZE = 18;
const RELIC_ICON_SIZE = 20;

/** Every hero of the game, in the shape the hero picker takes. */
const ALL_HEROES: readonly OwnedHero[] = HEROES.map(({ id }) => ({
  ascension: 0,
  awakening: 0,
  id,
  level: 0,
  starUpId: null,
})).toSorted((left, right) =>
  heroName(left.id).localeCompare(heroName(right.id))
);

interface Message {
  isError: boolean;
  text: string;
}

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** Reads a picked file into builds to add, and what to tell the player about it. */
const readImport = (
  fileName: string,
  text: string
): { guides: BuildGuide[]; message: Message } => {
  const result = parseGuideFile(text);
  if (!result.ok) {
    return {
      guides: [],
      message: {
        isError: true,
        text: `Could not import ${fileName}: ${result.error}.`,
      },
    };
  }
  const { dropped, guides, skipped } = result;
  const [first, ...others] = guides;
  const parts = [
    first !== undefined && others.length === 0
      ? `Imported “${guideName(first)}” for ${heroName(first.heroId)}.`
      : `Imported ${plural(guides.length, "build")}.`,
  ];
  if (skipped > 0) {
    parts.push(
      `${plural(skipped, "build")} could not be read and ${skipped === 1 ? "was" : "were"} left out.`
    );
  }
  if (dropped > 0) {
    parts.push(
      `${plural(dropped, "detail")} the game doesn't allow ${dropped === 1 ? "was" : "were"} left out.`
    );
  }
  return { guides, message: { isError: false, text: parts.join(" ") } };
};

const ImportButton = ({
  onFile,
}: {
  onFile: (name: string, text: string) => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const readFile = async (
    event: ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const [file] = event.target.files ?? [];
    event.target.value = "";
    if (file !== undefined) {
      onFile(file.name, await file.text());
    }
  };
  return (
    <>
      <input
        accept=".json,application/json"
        aria-label="File of builds"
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
        size="sm"
        variant="outline"
      >
        <Upload aria-hidden data-icon="inline-start" />
        Import
      </Button>
    </>
  );
};

const GuideRow = ({
  guide,
  onCopy,
  onOpen,
  onRemove,
}: {
  guide: BuildGuide;
  onCopy: () => void;
  onOpen: () => void;
  onRemove: () => void;
}) => {
  const name = guideName(guide);
  const [main] = guide.relics;
  const relic = main === undefined ? undefined : relicById(main.id);
  const step = main === undefined ? undefined : relic?.steps[main.step];
  return (
    <li className="border-border flex items-center gap-1 border-b last:border-b-0">
      <button
        className="hover:bg-muted focus-visible:ring-ring/50 flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 px-2 py-2 text-left outline-none focus-visible:ring-2"
        onClick={onOpen}
        type="button"
      >
        <span className="min-w-0 truncate font-medium">{name}</span>
        {relic !== undefined && step !== undefined && (
          <span className="text-muted-foreground flex items-center gap-1">
            <RelicIcon relic={relic.id} size={RELIC_ICON_SIZE} />
            {relic.name} · {relicStepLabel(step)}
          </span>
        )}
        <span className="text-muted-foreground ml-auto">
          Changed {timeAgo(guide.updatedAt)}
        </span>
      </button>
      <Button
        aria-label={`Duplicate ${name}`}
        onClick={onCopy}
        size="icon-sm"
        title="Duplicate"
        variant="ghost"
      >
        <Copy aria-hidden />
      </Button>
      <Button
        aria-label={`Export ${name}`}
        onClick={() => {
          exportGuides([guide]);
        }}
        size="icon-sm"
        title="Export as a file"
        variant="ghost"
      >
        <Download aria-hidden />
      </Button>
      <ConfirmButton label={`Delete ${name}`} onConfirm={onRemove} />
    </li>
  );
};

const byNewest = (left: BuildGuide, right: BuildGuide): number =>
  right.updatedAt - left.updatedAt;

/** Builds by hero, heroes by name, newest build first. */
const groupByHero = (
  guides: readonly BuildGuide[]
): { guides: BuildGuide[]; heroId: string }[] => {
  const groups = new Map<string, BuildGuide[]>();
  for (const guide of guides) {
    groups.set(guide.heroId, [...(groups.get(guide.heroId) ?? []), guide]);
  }
  return [...groups]
    .map(([heroId, list]) => ({ guides: list.toSorted(byNewest), heroId }))
    .toSorted((left, right) =>
      heroName(left.heroId).localeCompare(heroName(right.heroId))
    );
};

const HeroGroup = ({
  guides,
  heroId,
  onAdd,
  onOpen,
  onRemove,
}: {
  guides: readonly BuildGuide[];
  heroId: string;
  onAdd: (guides: readonly BuildGuide[]) => void;
  onOpen: (guide: BuildGuide) => void;
  onRemove: (guide: BuildGuide) => void;
}) => {
  const hero = heroById(heroId);
  return (
    <section aria-label={heroName(heroId)} className="flex flex-col gap-1">
      <header className="flex items-center gap-1.5">
        <ElementIcon
          color={hero?.color ?? ""}
          size={ICON_SIZE}
          title={colorName(hero?.color ?? "")}
        />
        <h2 className="text-base font-semibold">{heroName(heroId)}</h2>
        <span className="text-muted-foreground flex items-center gap-1">
          <ClassIcon classId={hero?.class ?? ""} size={ICON_SIZE} />
          {classLabel(hero?.class ?? "")}
        </span>
      </header>
      <ul className="border-border flex flex-col border">
        {guides.map((guide) => (
          <GuideRow
            guide={guide}
            key={guide.id}
            onCopy={() => {
              onAdd([copyGuide(guide)]);
            }}
            onOpen={() => {
              onOpen(guide);
            }}
            onRemove={() => {
              onRemove(guide);
            }}
          />
        ))}
      </ul>
    </section>
  );
};

const NoGuides = ({ heroId }: { heroId: string | null }) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>
        {heroId === null
          ? "No builds yet"
          : `No builds for ${heroName(heroId)} yet`}
      </EmptyTitle>
      <EmptyDescription>
        {heroId === null
          ? "Pick a hero and press New build, or import a file somebody shared with you."
          : "Press New build to write the first one."}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

/** The saved builds, for every hero or for the picked one. */
export const GuideList = ({
  guides,
  heroId,
  onAdd,
  onCreate,
  onHeroChange,
  onOpen,
  onRemove,
}: {
  guides: readonly BuildGuide[];
  /** The hero whose builds are shown, or null for all. */
  heroId: string | null;
  onAdd: (guides: readonly BuildGuide[]) => void;
  onCreate: (guide: BuildGuide) => void;
  onHeroChange: (heroId: string | null) => void;
  onOpen: (guide: BuildGuide) => void;
  onRemove: (guide: BuildGuide) => void;
}) => {
  const [message, setMessage] = useState<Message | null>(null);
  const heroField = useRef<HTMLInputElement>(null);
  const shown = guides.filter(
    (guide) => heroId === null || guide.heroId === heroId
  );
  return (
    <>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <HeroCombobox
            className="max-w-xl min-w-64 flex-1"
            heroes={ALL_HEROES}
            inputRef={heroField}
            label="Hero"
            onChange={(hero) => {
              setMessage(null);
              onHeroChange(hero?.id ?? null);
            }}
            placeholder="Pick a hero to see or write their builds"
            showLevels={false}
            value={ALL_HEROES.find(({ id }) => id === heroId) ?? null}
          />
          <Button
            onClick={() => {
              if (heroId === null) {
                setMessage({
                  isError: false,
                  text: "Pick the hero the build is for, then press New build.",
                });
                heroField.current?.focus();
              } else {
                onCreate(createGuide(heroId));
              }
            }}
            size="sm"
          >
            <Plus aria-hidden data-icon="inline-start" />
            New build
          </Button>
          <ImportButton
            onFile={(name, text) => {
              const outcome = readImport(name, text);
              setMessage(outcome.message);
              if (outcome.guides.length > 0) {
                onAdd(outcome.guides);
                // Show what was imported, whichever hero it is for.
                onHeroChange(null);
              }
            }}
          />
          <Button
            disabled={shown.length === 0}
            onClick={() => {
              exportGuides(shown);
            }}
            size="sm"
            title="Save the builds listed below as one file"
            variant="outline"
          >
            <Download aria-hidden data-icon="inline-start" />
            {heroId === null ? "Export all" : "Export shown"}
          </Button>
        </div>
        {/* Always there, so that screen readers notice what is put in it. */}
        <p aria-live="polite" className="not-empty:pt-2">
          {message?.isError === false ? message.text : null}
        </p>
      </div>
      {message?.isError === true && (
        <Alert variant="destructive">
          <AlertTitle>{message.text}</AlertTitle>
        </Alert>
      )}
      {shown.length === 0 ? (
        <NoGuides heroId={heroId} />
      ) : (
        groupByHero(shown).map((group) => (
          <HeroGroup
            {...group}
            key={group.heroId}
            onAdd={(copies) => {
              onAdd(copies);
              setMessage({ isError: false, text: "Duplicated the build." });
            }}
            onOpen={onOpen}
            onRemove={(guide) => {
              onRemove(guide);
              setMessage({
                isError: false,
                text: `Deleted “${guideName(guide)}”.`,
              });
            }}
          />
        ))
      )}
    </>
  );
};
