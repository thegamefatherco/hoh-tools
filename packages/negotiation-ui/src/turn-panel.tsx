import type { PoolItem } from "@hoh-tools/negotiation/data";
import { OPEN_SLOT } from "@hoh-tools/negotiation/engine";
import type { Color } from "@hoh-tools/negotiation/engine";
import {
  formatCount,
  formatPercent,
  letterOf,
} from "@hoh-tools/negotiation/format";
import { Alert, AlertTitle } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hoh-tools/ui/components/card";
import { Spinner } from "@hoh-tools/ui/components/spinner";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { Dispatch } from "react";

import { ItemIcon } from "./item-art";
import { CHARACTERS } from "./session";
import type { Action, Game, GameStatus, Session, Turn } from "./session";
import { SlotCard, SlotSkeleton } from "./slot-card";
import { TurnBanner } from "./turn-banner";

const HISTORY_ICON_SIZE = 20;
const UNKNOWN = "–";

const COLOR_CLASS: Record<Color, string> = {
  G: "border-fb-green bg-fb-green-soft",
  O: "border-fb-orange bg-fb-orange-soft",
  R: "border-fb-red bg-fb-red-soft",
};
const COLOR_NAME: Record<Color, string> = {
  G: "green",
  O: "orange",
  R: "red",
};

interface Stats {
  count: string;
  pNow: string;
  pWin: string;
}

const statsOf = (session: Session, status: GameStatus): Stats => {
  const { result } = session;
  if (result === null) {
    return { count: UNKNOWN, pNow: UNKNOWN, pWin: UNKNOWN };
  }
  if (result.status === "error" || result.status === "inconsistent") {
    return { count: "0", pNow: UNKNOWN, pWin: "0%" };
  }
  const count = formatCount(result.count);
  if (status === "won") {
    return { count, pNow: UNKNOWN, pWin: "100%" };
  }
  if (status === "lost" || result.status === "over") {
    return { count, pNow: UNKNOWN, pWin: "0%" };
  }
  return {
    count,
    pNow: formatPercent(result.pNow),
    pWin: formatPercent(result.pWin),
  };
};

const titleSuffix = (
  session: Session,
  game: Game,
  status: GameStatus
): string => {
  if (status === "won") {
    return "Solved";
  }
  if (status === "lost") {
    return "Out of turns";
  }
  return `Turn ${session.history.length + 1} of ${game.turns}`;
};

const hintOf = (session: Session, isReady: boolean): string => {
  if (session.filledFromGame) {
    return "Filled from the game: check it, then submit.";
  }
  return isReady ? "" : "Mark a colour on every slot to submit.";
};

const StatTile = ({ label, value }: { label: string; value: string }) => (
  <div className="border-border bg-muted/40 grid gap-1 border p-2.5">
    <dd className="font-mono text-xl font-semibold tabular-nums">{value}</dd>
    <dt className="text-muted-foreground text-xs">{label}</dt>
  </div>
);

const HistoryRow = ({
  pool,
  turn,
  turnNumber,
}: {
  pool: readonly PoolItem[];
  turn: Turn;
  turnNumber: number;
}) => {
  const cells = turn.guess.map((item, slot) => ({
    color: turn.colors[slot],
    item,
    slot,
  }));
  return (
    <li className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground w-14 shrink-0 font-mono text-xs">
        Turn {turnNumber}
      </span>
      {cells.map((cell) => (
        <span
          className={cn(
            "flex min-w-12 items-center justify-center gap-1 border px-1.5 py-1 font-mono text-xs font-semibold",
            COLOR_CLASS[cell.color]
          )}
          key={cell.slot}
          title={`Slot ${cell.slot + 1}: ${letterOf(cell.item)} · ${pool[cell.item].label}`}
        >
          <ItemIcon item={pool[cell.item]} size={HISTORY_ICON_SIZE} />
          {letterOf(cell.item)}
          <span className="sr-only">{COLOR_NAME[cell.color]}</span>
        </span>
      ))}
    </li>
  );
};

const SLOT_NUMBERS = Array.from({ length: CHARACTERS }, (_, slot) => slot);

/**
 * The turn's slots. While the solver works they stay as they were, and before the first
 * recommendation placeholders take their place, so the page doesn't move.
 */
const TurnSlots = ({
  dispatch,
  game,
  session,
}: {
  dispatch: Dispatch<Action>;
  game: Game;
  session: Session;
}) => {
  const { busy, colors, pending, placement, result } = session;
  const shown = placement === null ? pending : { colors, placement };
  if (shown === null && !busy) {
    return null;
  }
  const recommended = result?.status === "ok" ? result.guess : [];
  const locked = result !== null && "locked" in result ? result.locked : [];
  return (
    <div className="@container">
      <div className="grid gap-2 @3xl:grid-cols-5">
        {shown === null
          ? SLOT_NUMBERS.map((slot) => <SlotSkeleton key={slot} slot={slot} />)
          : shown.placement.map((item, slot) => (
              <SlotCard
                color={shown.colors[slot] ?? null}
                dispatch={dispatch}
                isChanged={placement !== null && recommended[slot] !== item}
                isLocked={(locked[slot] ?? OPEN_SLOT) !== OPEN_SLOT}
                isPending={placement === null}
                itemIndex={item}
                // Slots have no id: their position is what they are.
                // oxlint-disable-next-line react/no-array-index-key
                key={slot}
                pool={game.pool}
                slot={slot}
              />
            ))}
      </div>
    </div>
  );
};

export const TurnPanel = ({
  dispatch,
  game,
  session,
  status,
}: {
  dispatch: Dispatch<Action>;
  game: Game;
  session: Session;
  status: GameStatus;
}) => {
  const { busy, colors, history, placement } = session;
  const stats = statsOf(session, status);
  const turns = history.map((turn, index) => ({ number: index + 1, turn }));
  const isFinished = status !== "playing" || placement === null;
  const isReady = !isFinished && colors.every((color) => color !== null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            Stage {game.encounter.stage + 1} · Encounter{" "}
            {game.encounter.encounterId + 1} ·{" "}
            {titleSuffix(session, game, status)}
          </h2>
          <output
            aria-live="polite"
            className="text-muted-foreground flex min-w-3.5 shrink-0 items-center gap-1.5 text-xs font-normal"
          >
            {/* The spinner alone when narrow: the text would wrap the title. */}
            {busy ? (
              <>
                <Spinner
                  aria-hidden
                  className="size-3.5 motion-reduce:animate-none"
                />
                <span className="sr-only sm:not-sr-only">Calculating…</span>
              </>
            ) : null}
          </output>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid grid-cols-3 gap-2">
          <StatTile
            label="Chance to clear all slots from here"
            value={stats.pWin}
          />
          <StatTile
            label="Chance this turn is the full solve"
            value={stats.pNow}
          />
          <StatTile label="Combinations still possible" value={stats.count} />
        </dl>

        <TurnBanner session={session} status={status} />
        {status === "playing" ? (
          <TurnSlots dispatch={dispatch} game={game} session={session} />
        ) : null}

        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={busy || !isReady}
              onClick={() => {
                dispatch({ type: "submit" });
              }}
            >
              Submit result
            </Button>
            <Button
              disabled={busy || isFinished}
              onClick={() => {
                dispatch({ type: "all-green" });
              }}
              variant="outline"
            >
              All green
            </Button>
            <Button
              disabled={history.length === 0}
              onClick={() => {
                dispatch({ type: "undo" });
              }}
              variant="outline"
            >
              Undo last turn
            </Button>
          </div>
          {/* Always there, so that nothing below moves when it changes. */}
          <p className="text-muted-foreground min-h-4 text-xs">
            {isFinished ? "" : hintOf(session, isReady)}
          </p>
        </div>
        {session.syncNotice === null ? null : (
          <Alert role="status" variant="destructive">
            <AlertTitle>{session.syncNotice}</AlertTitle>
          </Alert>
        )}

        <section aria-labelledby="negotiation-history" className="grid gap-2">
          <h3 className="text-sm font-medium" id="negotiation-history">
            History
          </h3>
          {turns.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              No turns played yet.
            </p>
          ) : (
            <ol className="grid gap-1.5">
              {turns.map(({ number, turn }) => (
                <HistoryRow
                  key={number}
                  pool={game.pool}
                  turn={turn}
                  turnNumber={number}
                />
              ))}
            </ol>
          )}
        </section>
      </CardContent>
    </Card>
  );
};
