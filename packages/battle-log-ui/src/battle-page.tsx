import type {
  BattleDetails,
  BattleSummary,
} from "@hoh-tools/battle-log/record";
import { createTimeline, fromDefense } from "@hoh-tools/battle-log/timeline";
import type { Timeline } from "@hoh-tools/battle-log/timeline";
import { ConfirmButton } from "@hoh-tools/equipment-ui/confirm-button";
import {
  readReplay,
  UnknownReplayFormatError,
} from "@hoh-tools/gamedata/proto/battle-replay";
import type { BattleReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import { Alert, AlertTitle } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { LoadError, LoadingState } from "@hoh-tools/ui/components/load-state";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hoh-tools/ui/components/tabs";
import { ArrowLeft, Pin, PinOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { BattleRecap } from "./battle-recap.tsx";
import { battleTitle, STYLE_LABELS } from "./battle-title.ts";
import { formatSeconds, formatWhen } from "./format.ts";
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

/** A view spaces its parts like the page does. */
const PANEL = "flex flex-col gap-3 text-xs";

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
        <Alert variant="destructive">
          <AlertTitle>{recording.problem}</AlertTitle>
        </Alert>
      )}
      {view === undefined ? (
        recording === null && <NothingKnown mode={summary.mode} />
      ) : (
        <Tabs
          className="gap-3"
          onValueChange={(next: View) => {
            setPicked(next);
          }}
          value={view}
        >
          <TabsList>
            {views.map((id) => (
              <TabsTrigger key={id} value={id}>
                {VIEW_LABELS[id]}
              </TabsTrigger>
            ))}
          </TabsList>
          {recording !== null && "replay" in recording && (
            <>
              <TabsContent className={PANEL} value="replay">
                <ReplayPlayer
                  isMirrored={isDefense}
                  replay={recording.replay}
                  timeline={recording.timeline}
                />
              </TabsContent>
              <TabsContent className={PANEL} value="statistics">
                <ReplayStatistics timeline={recording.timeline} />
              </TabsContent>
            </>
          )}
          <TabsContent className={PANEL} value="recap">
            <BattleRecap details={details} summary={summary} />
          </TabsContent>
          <TabsContent className={PANEL} value="lineups">
            <LineUps details={details} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
};

/** Reads what is known beyond the list; keyed, it reads again when more is known. */
const LoadedDetails = ({
  loadDetails,
  onRetry,
  summary,
}: {
  loadDetails: (id: string) => Promise<BattleDetails | null>;
  onRetry: () => void;
  summary: BattleSummary;
}) => {
  const [details, setDetails] = useState<
    BattleDetails | "failed" | "missing" | null
  >(null);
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
          setDetails("failed");
        }
      }
    };
    void load();
    return () => {
      isActive = false;
    };
  }, [id, loadDetails]);
  if (details === null) {
    return <LoadingState label="Loading the battle…" />;
  }
  if (details === "failed") {
    return <LoadError onRetry={onRetry} title="Could not read this battle" />;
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
  /** Counts the reads, to start over after a failed one. */
  const [attempt, setAttempt] = useState(0);
  // The battle replaces the list: start at its top, wherever the list was scrolled to.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const isPinned = summary.isPinned === true;
  const facts = [
    formatWhen(summary.at),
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
        <h1
          className="min-w-0 text-base font-semibold outline-none"
          ref={headingRef}
          tabIndex={-1}
        >
          {battleTitle(summary)}
        </h1>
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
        key={`${summary.detail}-${attempt}`}
        loadDetails={loadDetails}
        onRetry={() => {
          setAttempt((current) => current + 1);
        }}
        summary={summary}
      />
    </>
  );
};
