import type {
  BattleDetails,
  BattleSummary,
} from "@hoh-tools/battle-log/record";
import { createTimeline, fromDefense } from "@hoh-tools/battle-log/timeline";
import type { Timeline } from "@hoh-tools/battle-log/timeline";
import { ConfirmButton } from "@hoh-tools/equipment-ui/confirm-button";
import { Segmented } from "@hoh-tools/equipment-ui/controls";
import {
  readReplay,
  UnknownReplayFormatError,
} from "@hoh-tools/gamedata/proto/battle-replay";
import type { BattleReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import { Button } from "@hoh-tools/ui/components/button";
import { ArrowLeft, Pin, PinOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { BattleRecap } from "./battle-recap.tsx";
import { battleTitle, STYLE_LABELS } from "./battle-title.ts";
import { formatSeconds } from "./format.ts";
import { LineUps } from "./line-ups.tsx";
import { ReplayPlayer } from "./replay-player.tsx";
import { ReplayStatistics } from "./replay-statistics.tsx";
import { ResultLabel } from "./result-label.tsx";

type View = "lineups" | "recap" | "replay" | "statistics";

const VIEW_LABELS: Readonly<Record<View, string>> = {
  lineups: "Line-ups",
  recap: "Recap",
  replay: "Replay",
  statistics: "Statistics",
};

const when = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  hourCycle: "h23",
  timeStyle: "short",
});

type Recording =
  | { problem: string }
  | { replay: BattleReplay; timeline: Timeline };

const openRecording = (
  recording: Uint8Array | undefined,
  isDefense: boolean
): Recording | null => {
  if (recording === undefined) {
    return null;
  }
  try {
    const read = readReplay(recording);
    const replay = isDefense ? fromDefense(read) : read;
    return { replay, timeline: createTimeline(replay) };
  } catch (error) {
    console.error("[hoh-tools] Could not read a replay", error);
    return {
      problem:
        error instanceof UnknownReplayFormatError
          ? "The game has changed how it records battles. The replay is kept: a newer version of HoH Tools may be able to play it."
          : "The replay can't be read.",
    };
  }
};

const viewsOf = (
  { own, totals, waves }: BattleDetails,
  recording: Recording | null
): View[] => [
  ...(recording !== null && "replay" in recording
    ? (["replay", "statistics"] as const)
    : []),
  ...(totals !== null || waves.some(({ left }) => left !== null)
    ? (["recap"] as const)
    : []),
  ...(own.length > 0 || waves.some(({ enemies }) => enemies.length > 0)
    ? (["lineups"] as const)
    : []),
];

const NothingKnown = ({ mode }: Pick<BattleSummary, "mode">) => (
  <p className="text-muted-foreground">
    {mode === "atlantis"
      ? "Only the game's log entry is known. Open this battle's replay in the game, while it still offers it, and it is saved here."
      : "Nothing more is known about this battle. Older battles lose their details when the log gets too large, unless they are pinned."}
  </p>
);

const Details = ({
  details,
  summary,
}: {
  details: BattleDetails;
  summary: BattleSummary;
}) => {
  const [picked, setPicked] = useState<View | null>(null);
  const isDefense = summary.side === "defense";
  const recording = useMemo(
    () => openRecording(details.replay, isDefense),
    [details.replay, isDefense]
  );
  const views = viewsOf(details, recording);
  const view = picked !== null && views.includes(picked) ? picked : views[0];
  return (
    <>
      {recording !== null && "problem" in recording && (
        <p className="text-destructive" role="alert">
          {recording.problem}
        </p>
      )}
      {view === undefined ? (
        recording === null && <NothingKnown mode={summary.mode} />
      ) : (
        <Segmented
          label="View"
          onChange={setPicked}
          options={views.map((id) => ({ id, label: VIEW_LABELS[id] }))}
          value={view}
        />
      )}
      {recording !== null && "replay" in recording && view === "replay" && (
        <ReplayPlayer
          isMirrored={isDefense}
          replay={recording.replay}
          timeline={recording.timeline}
        />
      )}
      {recording !== null && "replay" in recording && view === "statistics" && (
        <ReplayStatistics timeline={recording.timeline} />
      )}
      {view === "recap" && <BattleRecap details={details} summary={summary} />}
      {view === "lineups" && <LineUps details={details} />}
    </>
  );
};

/** Reads what is known beyond the list; keyed, it reads again when more is known. */
const LoadedDetails = ({
  loadDetails,
  summary,
}: {
  loadDetails: (id: string) => Promise<BattleDetails | null>;
  summary: BattleSummary;
}) => {
  const [details, setDetails] = useState<BattleDetails | "missing" | null>(
    null
  );
  const { id } = summary;
  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const loaded = await loadDetails(id);
        if (isActive) {
          setDetails(loaded ?? "missing");
        }
      } catch (error) {
        console.error("[hoh-tools] Could not read a battle", error);
        if (isActive) {
          setDetails("missing");
        }
      }
    };
    void load();
    return () => {
      isActive = false;
    };
  }, [id, loadDetails]);
  if (details === null) {
    return null;
  }
  return details === "missing" ? (
    <NothingKnown mode={summary.mode} />
  ) : (
    <Details details={details} summary={summary} />
  );
};

/** Everything that is known about one battle. */
export const BattlePage = ({
  loadDetails,
  onBack,
  onDelete,
  onPin,
  summary,
}: {
  loadDetails: (id: string) => Promise<BattleDetails | null>;
  onBack: () => void;
  onDelete: () => void;
  onPin: (isPinned: boolean) => void;
  summary: BattleSummary;
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The battle replaces the list: start at its top, wherever the list was scrolled to.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const isPinned = summary.isPinned === true;
  const facts = [
    when.format(summary.at),
    summary.server,
    ...(summary.side === null
      ? []
      : [summary.side === "defense" ? "Defense" : "Attack"]),
    ...(summary.style === undefined ? [] : [STYLE_LABELS[summary.style]]),
    ...(summary.duration === undefined
      ? []
      : [`${formatSeconds(summary.duration)} of fighting`]),
    ...(summary.opponent?.alliance === undefined
      ? []
      : [`Against ${summary.opponent.alliance}`]),
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-label="Back to battles"
          onClick={onBack}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowLeft aria-hidden />
        </Button>
        <ResultLabel result={summary.result} />
        <h3
          className="min-w-0 text-sm font-semibold outline-none"
          ref={headingRef}
          tabIndex={-1}
        >
          {battleTitle(summary)}
        </h3>
        <span className="ml-auto flex items-center gap-1">
          <Button
            onClick={() => {
              onPin(!isPinned);
            }}
            size="sm"
            title="Pinned battles are kept when the log gets too large"
            variant="ghost"
          >
            {isPinned ? (
              <PinOff aria-hidden data-icon="inline-start" />
            ) : (
              <Pin aria-hidden data-icon="inline-start" />
            )}
            {isPinned ? "Unpin" : "Pin"}
          </Button>
          <ConfirmButton label="Delete this battle" onConfirm={onDelete} />
        </span>
      </div>
      <p className="text-muted-foreground">{facts.join(" · ")}</p>
      <LoadedDetails
        key={summary.detail}
        loadDetails={loadDetails}
        summary={summary}
      />
    </>
  );
};
