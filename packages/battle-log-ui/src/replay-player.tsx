import { waveAt } from "@hoh-tools/battle-log/timeline";
import type { Timeline } from "@hoh-tools/battle-log/timeline";
import { Segmented } from "@hoh-tools/equipment-ui/controls";
import type { BattleReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import { Button } from "@hoh-tools/ui/components/button";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { Slider } from "@hoh-tools/ui/components/slider";
import { VirtualList } from "@hoh-tools/ui/components/virtual-list";
import { cn } from "@hoh-tools/ui/lib/utils";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { KeyboardEvent } from "react";

import { createBattlefield } from "./draw-battlefield.ts";
import type { BattlefieldColors } from "./draw-battlefield.ts";
import { formatClock } from "./format.ts";
import { momentsOf } from "./replay-events.ts";
import type { Moment } from "./replay-events.ts";
import { SideDot } from "./side-dot.tsx";
import { SPEEDS, usePlayback } from "./use-playback.ts";

const ASPECT = 16 / 9;
const MAX_HEIGHT = 520;
const FONT = "11px 'Inter Variable', sans-serif";
const PERCENT = 100;
const SLIDER_STEP = 100;
/** How far the arrow keys go, in milliseconds. */
const SKIP_MS = 1000;
const MOMENT_HEIGHT = 28;
/** So that "next" doesn't stay at the moment it just went to. */
const SAME_MS = 1;

const SPEED_OPTIONS = SPEEDS.map((speed) => ({
  id: speed as number,
  label: `${speed}×`,
}));

const readColors = (element: Element): BattlefieldColors => {
  const style = getComputedStyle(element);
  const color = (name: string): string => style.getPropertyValue(name);
  return {
    background: color("--card"),
    enemy: color("--battle-enemy"),
    muted: color("--muted-foreground"),
    own: color("--battle-own"),
    text: color("--foreground"),
  };
};

const momentKey = ({ key }: Moment): string => key;

/** Deaths and abilities on the scrubber, and where the waves begin. */
const Markers = ({
  duration,
  moments,
}: {
  duration: number;
  moments: readonly Moment[];
}) => (
  <div aria-hidden className="relative h-2">
    {moments.map(({ at, key, kind }) => (
      <span
        className={cn(
          "absolute bottom-0 w-px",
          kind === "death" && "bg-destructive h-2",
          kind === "ability" && "bg-muted-foreground h-1",
          kind === "wave" && "bg-foreground h-2",
          kind === "control" && "hidden"
        )}
        key={key}
        style={{ left: `${(at / duration) * PERCENT}%` }}
      />
    ))}
  </div>
);

/** Plays a recording: the battlefield from above, a scrubber, and the same in words. */
export const ReplayPlayer = ({
  isMirrored,
  replay,
  timeline,
}: {
  /** Puts the player's side on the left, where the attacker is. */
  isMirrored: boolean;
  replay: BattleReplay;
  timeline: Timeline;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { duration, waves } = timeline;
  const draw = useMemo(
    () => createBattlefield(replay, timeline, isMirrored),
    [isMirrored, replay, timeline]
  );
  const moments = useMemo(() => momentsOf(timeline), [timeline]);

  const paint = useCallback(
    (at: number): void => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (canvas === null || context === null || context === undefined) {
        return;
      }
      const ratio = devicePixelRatio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.font = FONT;
      draw(
        context,
        { height: canvas.height / ratio, width: canvas.width / ratio },
        readColors(canvas),
        at
      );
    },
    [draw]
  );
  const playback = usePlayback(duration, paint);
  const { at, clock, isPlaying, seek, setSpeed, speed, toggle } = playback;

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = canvas?.parentElement;
    if (canvas === null || frame === null || frame === undefined) {
      return;
    }
    // Sharp on every screen: as many pixels as it is shown with.
    const observer = new ResizeObserver(() => {
      const width = frame.clientWidth;
      const height = Math.min(MAX_HEIGHT, width / ASPECT);
      canvas.style.height = `${height}px`;
      canvas.width = Math.round(width * devicePixelRatio);
      canvas.height = Math.round(height * devicePixelRatio);
      paint(clock.current);
    });
    observer.observe(frame);
    return () => {
      observer.disconnect();
    };
  }, [clock, paint]);

  const next = moments.find((moment) => moment.at > at + SAME_MS);
  const previous = moments.findLast((moment) => moment.at < at - SAME_MS);
  const current = moments.findLast((moment) => moment.at <= at);
  const wave = waveAt(timeline, at);

  const onKeyDown = (event: KeyboardEvent): void => {
    const step = { ArrowLeft: -SKIP_MS, ArrowRight: SKIP_MS }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      seek(at + step);
    }
  };

  return (
    <div className="grid gap-3 @4xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="grid content-start gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="bg-battle-own size-2.5 rounded-full" />
            Your side
          </span>
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="bg-battle-enemy size-2.5 rounded-full"
            />
            Enemy
          </span>
          {waves.length > 1 && (
            <span className="ml-auto">
              <Segmented
                label="Wave"
                onChange={(index) => {
                  seek(waves[index]?.start ?? 0);
                }}
                options={waves.map((_wave, index) => ({
                  id: index,
                  label: `Wave ${index + 1}`,
                }))}
                value={wave}
              />
            </span>
          )}
        </div>
        <button
          aria-label={`Battlefield at ${formatClock(at)}. Press to ${isPlaying ? "pause" : "play"}; the arrow keys go a second back or forward.`}
          className="bg-card border-border focus-visible:ring-ring/50 block w-full cursor-pointer border outline-none focus-visible:ring-2"
          onClick={toggle}
          onKeyDown={onKeyDown}
          type="button"
        >
          <canvas className="block w-full" ref={canvasRef} />
        </button>
        <div>
          <Markers duration={duration} moments={moments} />
          <Slider
            aria-label="Time"
            max={duration}
            min={0}
            onValueChange={(value) => {
              const [moment] = [value].flat();
              if (moment !== undefined) {
                seek(moment);
              }
            }}
            step={SLIDER_STEP}
            value={[at]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            aria-label="Previous moment"
            disabled={previous === undefined}
            onClick={() => {
              seek(previous?.at ?? 0);
            }}
            size="icon-sm"
            title="Previous moment"
            variant="ghost"
          >
            <SkipBack aria-hidden />
          </Button>
          <Button onClick={toggle} size="sm">
            {isPlaying ? (
              <Pause aria-hidden data-icon="inline-start" />
            ) : (
              <Play aria-hidden data-icon="inline-start" />
            )}
            {isPlaying ? "Pause" : "Play"}
          </Button>
          <Button
            aria-label="Next moment"
            disabled={next === undefined}
            onClick={() => {
              seek(next?.at ?? duration);
            }}
            size="icon-sm"
            title="Next moment"
            variant="ghost"
          >
            <SkipForward aria-hidden />
          </Button>
          <span className="text-muted-foreground px-2 tabular-nums">
            {formatClock(at)} / {formatClock(duration)}
          </span>
          <span className="ml-auto">
            <Segmented
              label="Speed"
              onChange={setSpeed}
              options={SPEED_OPTIONS}
              value={speed}
            />
          </span>
        </div>
      </div>
      <section aria-label="Moments" className="border-border border">
        <ScrollArea viewportClassName="max-h-[34rem]">
          <VirtualList
            aria-label="What happened"
            estimateRowHeight={MOMENT_HEIGHT}
            getKey={momentKey}
            items={moments}
            renderItem={(moment) => (
              <button
                aria-current={moment === current ? "time" : undefined}
                className={cn(
                  "hover:bg-muted focus-visible:ring-ring/50 flex w-full cursor-pointer gap-2 px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset",
                  moment === current && "bg-muted",
                  moment.at > at && "text-muted-foreground"
                )}
                onClick={() => {
                  seek(moment.at);
                }}
                type="button"
              >
                <span className="shrink-0 tabular-nums">
                  {formatClock(moment.at)}
                </span>
                {moment.side !== null && (
                  <SideDot className="mt-1 size-2" side={moment.side} />
                )}
                <span
                  className={cn(
                    "min-w-0",
                    (moment.kind === "death" || moment.kind === "wave") &&
                      "font-medium"
                  )}
                >
                  {moment.text}
                </span>
              </button>
            )}
          />
        </ScrollArea>
      </section>
    </div>
  );
};
