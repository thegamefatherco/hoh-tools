import {
  attributeName,
  GROUPS,
  setById,
  slotAttributes,
  SLOT_IDS,
  slotName,
} from "@hoh-tools/equipment/data";
import {
  isEmptyLoadout,
  LINE_LISTS,
  MATCHUP_LISTS,
  matchupKey,
  matchupName,
  slotTarget,
} from "@hoh-tools/equipment/guides";
import type {
  BuildGuide,
  GuideLine,
  Loadout,
  Matchup,
  SlotTarget,
} from "@hoh-tools/equipment/guides";
import {
  layerPicks,
  nodeLevel,
  pantheonTree,
} from "@hoh-tools/equipment/pantheon";
import { relicById, relicStepLabel } from "@hoh-tools/equipment/relics";

import { SetBadges } from "./build-cards.tsx";
import { MatchupIcon, matchupDetail } from "./guide-matchups.tsx";
import {
  BlockNote,
  LayerRow,
  NodeLabel,
  NodeRing,
  PANTHEON_TREE,
  PantheonTotal,
} from "./guide-pantheon.tsx";
import { RelicCostText, RelicHeading, RelicTotal } from "./guide-relics.tsx";
import { GuideSection } from "./guide-section.tsx";
import { LINE_TITLES, mainStatsText, MATCHUP_TITLES } from "./guide-text.ts";
import { AttributeIcon, SlotIcon } from "./icons.tsx";

const SLOT_ICON_SIZE = 18;
const STAT_ICON_SIZE = 16;

const Comment = ({ text }: { text: string }) =>
  text.trim() === "" ? null : <p className="break-words">{text}</p>;

const SlotView = ({ slot, target }: { slot: string; target: SlotTarget }) => {
  const { main } = slotAttributes(slot);
  const mains = main.length === 1 ? main : target.main;
  return (
    <li className="border-border flex min-w-0 flex-col gap-1.5 border p-2">
      <span className="flex items-center gap-2 font-medium">
        <SlotIcon size={SLOT_ICON_SIZE} slot={slot} />
        {slotName(slot)}
      </span>
      <span>
        <span className="text-muted-foreground">
          {mains.length > 1 ? "Main, best first: " : "Main: "}
        </span>
        {mains.length === 0 ? "any" : mainStatsText(mains)}
      </span>
      {target.subs.length > 0 && (
        <ol aria-label={`${slotName(slot)} sub stats, most important first`}>
          {target.subs.map((attr, index) => (
            <li className="flex items-center gap-1.5" key={attr}>
              <span className="text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <AttributeIcon attr={attr} size={STAT_ICON_SIZE} />
              {attributeName(attr)}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
};

const LoadoutView = ({ loadout }: { loadout: Loadout }) => (
  <li className="border-border flex flex-col gap-2 border p-3">
    {loadout.name.trim() !== "" && (
      <h5 className="font-medium break-words">{loadout.name}</h5>
    )}
    {[...GROUPS.keys()].map((group) => {
      const sets = loadout.sets.filter((set) => setById(set)?.group === group);
      return sets.length === 0 ? null : (
        <div className="flex flex-wrap items-center gap-2" key={group}>
          <span className="text-muted-foreground">
            {group} {sets.length === 1 ? "set" : "sets, best first"}
          </span>
          <SetBadges sets={sets} />
        </div>
      );
    })}
    {Object.keys(loadout.slots).length > 0 && (
      <ul className="grid gap-2 @xl:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-5">
        {SLOT_IDS.filter((slot) => Object.hasOwn(loadout.slots, slot)).map(
          (slot) => (
            <SlotView
              key={slot}
              slot={slot}
              target={slotTarget(loadout, slot)}
            />
          )
        )}
      </ul>
    )}
    <Comment text={loadout.note} />
  </li>
);

const RelicsView = ({ guide }: { guide: BuildGuide }) => (
  <GuideSection meta={<RelicTotal relics={guide.relics} />} title="Relics">
    <ul className="grid gap-2 @3xl:grid-cols-2">
      {guide.relics.map((pick, index) => {
        const relic = relicById(pick.id);
        const step = relic?.steps[pick.step];
        return relic === undefined || step === undefined ? null : (
          <li
            className="border-border flex min-w-0 flex-col gap-1.5 border p-2"
            key={pick.id}
          >
            <div className="flex items-center gap-2">
              <RelicHeading isMain={index === 0} relic={relic} />
              <span className="ml-auto shrink-0 tabular-nums">
                {relicStepLabel(step)}
              </span>
            </div>
            <RelicCostText relic={relic} step={pick.step} />
            <p className="text-muted-foreground">{step.ability}</p>
            <Comment text={pick.note} />
          </li>
        );
      })}
    </ul>
  </GuideSection>
);

/** The tree as in the game: picked nodes with their effect, the others only to find the place. */
const PantheonView = ({ guide }: { guide: BuildGuide }) => {
  const { heroId, pantheon } = guide;
  const layers = pantheonTree(heroId).filter(
    (layer) => layerPicks(layer, pantheon) > 0
  );
  return (
    <GuideSection
      meta={<PantheonTotal heroId={heroId} picks={pantheon} />}
      title="Pantheon"
    >
      <ol className={PANTHEON_TREE}>
        {layers.map((layer, index) => (
          <li className="flex flex-col gap-1 text-center" key={layer.index}>
            <span className="sr-only">Layer {layer.index}</span>
            <BlockNote heroId={heroId} layer={layer} picks={pantheon} />
            <LayerRow
              heroId={heroId}
              isLast={index === layers.length - 1}
              layer={layer}
              picks={pantheon}
              renderNode={(node) => {
                const level = nodeLevel(pantheon, node.id);
                const state = level > 0 ? "picked" : "unavailable";
                return (
                  <span
                    aria-hidden={level === 0}
                    className="relative flex flex-col items-center gap-1 p-1"
                  >
                    <NodeRing node={node} state={state} />
                    {level > 0 && (
                      <NodeLabel level={level} node={node} state={state} />
                    )}
                  </span>
                );
              }}
            />
          </li>
        ))}
      </ol>
    </GuideSection>
  );
};

const MatchupsView = ({
  entries,
  title,
}: {
  entries: readonly Matchup[];
  title: string;
}) => (
  <GuideSection title={title}>
    <ul className="flex flex-col">
      {entries.map((entry) => (
        <li
          className="border-border flex flex-col gap-0.5 border-b py-1.5 last:border-b-0"
          key={matchupKey(entry)}
        >
          <span className="flex items-center gap-2 font-medium">
            <span className="flex shrink-0 items-center gap-0.5 empty:hidden">
              <MatchupIcon id={entry.id} kind={entry.kind} />
            </span>
            {matchupName(entry)}
            <span className="text-muted-foreground font-normal">
              {matchupDetail(entry)}
            </span>
          </span>
          <Comment text={entry.comment} />
        </li>
      ))}
    </ul>
  </GuideSection>
);

const LinesView = ({
  lines,
  title,
}: {
  lines: readonly GuideLine[];
  title: string;
}) => (
  <GuideSection title={title}>
    <ul className="flex list-disc flex-col gap-1 pl-4">
      {lines.map((line) => (
        <li className="break-words" key={line.id}>
          {line.text}
        </li>
      ))}
    </ul>
  </GuideSection>
);

/** A build to read: only the parts that were filled in. */
export const GuideRead = ({ guide }: { guide: BuildGuide }) => {
  const loadouts = guide.loadouts.filter((entry) => !isEmptyLoadout(entry));
  const matchups = MATCHUP_LISTS.filter((list) => guide[list].length > 0);
  const lines = LINE_LISTS.map((list) => ({
    list,
    written: guide[list].filter(({ text }) => text.trim() !== ""),
  })).filter(({ written }) => written.length > 0);
  const hasPantheon = Object.keys(guide.pantheon).length > 0;
  const hasNotes = guide.notes.trim() !== "";
  const isEmpty =
    loadouts.length === 0 &&
    guide.relics.length === 0 &&
    !hasPantheon &&
    matchups.length === 0 &&
    lines.length === 0 &&
    !hasNotes;

  if (isEmpty) {
    return (
      <p className="text-muted-foreground">
        Nothing is filled in yet. Switch to Edit to write this build.
      </p>
    );
  }
  return (
    <>
      {loadouts.length > 0 && (
        <GuideSection title="Loadouts">
          <ul className="flex flex-col gap-3">
            {loadouts.map((loadout) => (
              <LoadoutView key={loadout.id} loadout={loadout} />
            ))}
          </ul>
        </GuideSection>
      )}
      {guide.relics.length > 0 && <RelicsView guide={guide} />}
      {hasPantheon && <PantheonView guide={guide} />}
      {matchups.length > 0 && (
        <div className="grid gap-4 @3xl:grid-cols-3">
          {matchups.map((list) => (
            <MatchupsView
              entries={guide[list]}
              key={list}
              title={MATCHUP_TITLES[list]}
            />
          ))}
        </div>
      )}
      {lines.length > 0 && (
        <div className="grid gap-4 @3xl:grid-cols-2">
          {lines.map(({ list, written }) => (
            <LinesView key={list} lines={written} title={LINE_TITLES[list]} />
          ))}
        </div>
      )}
      {hasNotes && (
        <GuideSection title="Guide">
          <p className="max-w-3xl break-words whitespace-pre-wrap">
            {guide.notes}
          </p>
        </GuideSection>
      )}
    </>
  );
};
