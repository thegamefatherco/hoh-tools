import {
  CLASS_IDS,
  className as classLabel,
  colorName,
  heroById,
  HERO_COLORS,
  HEROES,
} from "@hoh-tools/equipment/data";
import {
  GUIDE_LIMITS,
  matchupKey,
  matchupName,
  UNIT_TYPES,
} from "@hoh-tools/equipment/guides";
import type {
  BuildGuide,
  Matchup,
  MatchupKind,
  MatchupList,
  MatchupTarget,
} from "@hoh-tools/equipment/guides";
import { Button } from "@hoh-tools/ui/components/button";
import { X } from "lucide-react";
import { useMemo } from "react";

import { heroSearchText } from "./filters.ts";
import { CommentInput, GuideSection } from "./guide-section.tsx";
import { MATCHUP_KIND_LABELS, MATCHUP_TITLES } from "./guide-text.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import { SearchAdd } from "./search-add.tsx";
import type { AddGroup, AddOption } from "./search-add.tsx";
import type { GuideChange } from "./use-guides.ts";

const ICON_SIZE = 18;

/** Colour and class icons of a hero, class or colour; unit types have none. */
export const MatchupIcon = ({ id, kind }: MatchupTarget) => {
  if (kind === "class") {
    return <ClassIcon classId={id} size={ICON_SIZE} />;
  }
  if (kind === "color") {
    return <ElementIcon color={id} size={ICON_SIZE} />;
  }
  const hero = kind === "hero" ? heroById(id) : undefined;
  return hero === undefined ? null : (
    <>
      <ElementIcon color={hero.color} size={ICON_SIZE} />
      <ClassIcon classId={hero.class} size={ICON_SIZE} />
    </>
  );
};

interface MatchupOption extends AddOption {
  target: MatchupTarget;
}

/** What an entry is: a hero's class and colour, or the kind of group. */
export const matchupDetail = ({ id, kind }: MatchupTarget): string => {
  const hero = kind === "hero" ? heroById(id) : undefined;
  return hero === undefined
    ? MATCHUP_KIND_LABELS[kind]
    : `${classLabel(hero.class)} · ${colorName(hero.color)}`;
};

const optionsOf = (
  kind: MatchupKind,
  ids: readonly string[]
): MatchupOption[] =>
  ids.map((id) => {
    const target: MatchupTarget = { id, kind };
    return {
      detail: matchupDetail(target),
      icon: <MatchupIcon {...target} />,
      key: matchupKey(target),
      label: matchupName(target),
      searchText:
        kind === "hero"
          ? heroSearchText(id)
          : `${matchupName(target)} ${MATCHUP_KIND_LABELS[kind]}`,
      target,
    };
  });

const GROUPS: readonly AddGroup<MatchupOption>[] = [
  { items: optionsOf("class", CLASS_IDS), value: "Classes" },
  { items: optionsOf("color", HERO_COLORS), value: "Colours" },
  { items: optionsOf("unitType", UNIT_TYPES), value: "Unit types" },
  {
    items: optionsOf(
      "hero",
      HEROES.map(({ id }) => id)
    ).toSorted((left, right) => left.label.localeCompare(right.label)),
    value: "Heroes",
  },
];

/** The groups without one hero: nobody is paired with themselves. */
const groupsWithout = (heroId: string): AddGroup<MatchupOption>[] =>
  GROUPS.map(({ items, value }) => ({
    items: items.filter(
      ({ target }) => target.kind !== "hero" || target.id !== heroId
    ),
    value,
  }));

/** One list of heroes and groups of heroes, each with an optional comment. */
export const MatchupsEditor = ({
  guide,
  list,
  onChange,
}: {
  guide: BuildGuide;
  list: MatchupList;
  onChange: (change: GuideChange) => void;
}) => {
  const entries = guide[list];
  const title = MATCHUP_TITLES[list];
  const isFull = entries.length >= GUIDE_LIMITS.matchups;
  const groups = useMemo(
    () => (list === "pairedWith" ? groupsWithout(guide.heroId) : GROUPS),
    [guide.heroId, list]
  );
  const update = (change: (entries: Matchup[]) => Matchup[]): void => {
    onChange((current) => ({ ...current, [list]: change(current[list]) }));
  };
  return (
    <GuideSection title={title}>
      <SearchAdd
        addedKeys={new Set(entries.map(matchupKey))}
        disabled={isFull}
        emptyText="Nothing matches."
        groups={groups}
        label={`Add to ${title}`}
        onAdd={({ target }) => {
          update((current) => [...current, { ...target, comment: "" }]);
        }}
        placeholder={
          isFull
            ? `No more than ${GUIDE_LIMITS.matchups} entries`
            : "Add a hero, class, colour or unit type"
        }
      />
      <ul className="flex flex-col">
        {entries.map((entry) => {
          const key = matchupKey(entry);
          const name = matchupName(entry);
          return (
            <li
              className="border-border flex flex-col gap-1 border-b py-1.5 last:border-b-0"
              key={key}
            >
              <div className="flex items-center gap-2">
                <span className="flex shrink-0 items-center gap-0.5 empty:hidden">
                  <MatchupIcon id={entry.id} kind={entry.kind} />
                </span>
                <span className="min-w-0 truncate font-medium">{name}</span>
                <span className="text-muted-foreground truncate">
                  {matchupDetail(entry)}
                </span>
                <Button
                  aria-label={`Remove ${name}`}
                  className="ml-auto"
                  onClick={() => {
                    update((current) =>
                      current.filter((other) => matchupKey(other) !== key)
                    );
                  }}
                  size="icon-sm"
                  title="Remove"
                  variant="ghost"
                >
                  <X aria-hidden />
                </Button>
              </div>
              <CommentInput
                label={`Comment on ${name}`}
                onChange={(comment) => {
                  update((current) =>
                    current.map((other) =>
                      matchupKey(other) === key ? { ...other, comment } : other
                    )
                  );
                }}
                value={entry.comment}
              />
            </li>
          );
        })}
      </ul>
    </GuideSection>
  );
};
