import type {
  Milestone,
  MilestoneTrack,
} from "@hoh-tools/gamedata/proto/event-details";
import { Progress } from "@hoh-tools/ui/components/progress";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useId } from "react";

import { rewardsText } from "./reward-text.ts";
import type { RewardContext } from "./reward-text.ts";

const PERCENT = 100;
const numbers = new Intl.NumberFormat("en");

const UNITS: Readonly<Record<MilestoneTrack["kind"], string>> = {
  alliance: "alliance points",
  level: "wonder levels",
  pass: "points",
  points: "points",
};

/** A track without free rewards belongs to the most expensive pass. */
const isPaidOnly = ({ steps }: MilestoneTrack): boolean =>
  steps.every(({ rewards }) => rewards.length === 0);

const titleOf = (track: MilestoneTrack): string => {
  if (track.kind !== "pass") {
    return "Milestones";
  }
  const title = isPaidOnly(track) ? "Premium pass milestones" : "Milestones";
  return track.round === undefined || track.round === 1
    ? title
    : `${title}, round ${track.round}`;
};

const stepStatus = (
  { isCollected, points }: Milestone,
  progress: number | null
): string => {
  if (isCollected) {
    return "Collected";
  }
  if (progress === null) {
    return "";
  }
  return progress >= points ? "Reached" : "";
};

const Step = ({
  context,
  isNext,
  progress,
  step,
}: {
  context: RewardContext;
  isNext: boolean;
  progress: number | null;
  step: Milestone;
}) => {
  const { isCollected, points, premium, rewards } = step;
  const free = rewardsText(rewards, context);
  const paid = rewardsText(premium ?? [], context);
  return (
    <li
      className={cn(
        "border-border flex gap-x-3 border-t py-1",
        isCollected && "text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "w-14 shrink-0 text-right tabular-nums",
          isNext && "font-medium"
        )}
      >
        {numbers.format(points)}
      </span>
      <span className="grid min-w-0 flex-1">
        {free !== "" && <span>{free}</span>}
        {paid !== "" && (
          <span className="text-muted-foreground">
            {free === "" ? paid : `With the pass: ${paid}`}
          </span>
        )}
        {free === "" && paid === "" && (
          <span className="text-muted-foreground">Nothing at your age</span>
        )}
      </span>
      <span className="shrink-0">
        {isNext && progress !== null
          ? `${numbers.format(points - progress)} to go`
          : stepStatus(step, progress)}
      </span>
    </li>
  );
};

/** What an event gives for points, and how far the player is. */
export const EventMilestones = ({
  context,
  track,
}: {
  context: RewardContext;
  track: MilestoneTrack;
}) => {
  const headingId = useId();
  const { kind, progress, steps } = track;
  const total = steps.at(-1)?.points ?? 0;
  const next =
    progress === null
      ? undefined
      : steps.find(({ points }) => points > progress);
  return (
    <section aria-labelledby={headingId} className="grid gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-medium" id={headingId}>
          {titleOf(track)}
        </h3>
        <span className="text-muted-foreground tabular-nums">
          {progress === null
            ? `${numbers.format(total)} ${UNITS[kind]} in all`
            : `${numbers.format(progress)} / ${numbers.format(total)} ${UNITS[kind]}`}
        </span>
      </div>
      {progress !== null && total > 0 && (
        <Progress
          aria-labelledby={headingId}
          value={Math.min(PERCENT, (progress / total) * PERCENT)}
        />
      )}
      <ol>
        {steps.map((step) => (
          <Step
            context={context}
            isNext={step === next}
            key={step.points}
            progress={progress}
            step={step}
          />
        ))}
      </ol>
    </section>
  );
};
