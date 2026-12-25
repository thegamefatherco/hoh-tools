/** Runs long searches on the page's own thread in short slices, so it can paint and react. */

/** Work in one go before the page gets a turn. */
const SLICE_MS = 12;

export interface RunOptions {
  /** Milliseconds of work before settling for what was found so far. */
  budgetMs?: number;
  now?: () => number;
  /** Stops the search early; it still resolves with what was found so far. */
  signal?: AbortSignal;
}

export type RunOutcome<State, Result> =
  | { isDone: true; result: Result }
  /** Stopped or out of budget; `state` is the last one, null when there was none yet. */
  | { isDone: false; state: State | null };

/** Resolves on the next turn of the event loop. */
const nextTurn = (): Promise<void> =>
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in browsers
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/** Steps a search until it is done, stopped or out of budget. */
export const runInSlices = async <State, Result>(
  search: Generator<State, Result>,
  {
    budgetMs = Number.POSITIVE_INFINITY,
    now = () => performance.now(),
    onState,
    signal,
  }: RunOptions & {
    /** Called after every slice with the latest state. */
    onState?: (state: State) => void;
  } = {}
): Promise<RunOutcome<State, Result>> => {
  let state: State | null = null;
  let worked = 0;
  const isStopped = (): boolean => signal?.aborted === true;
  while (worked < budgetMs && !isStopped()) {
    const started = now();
    let spent = 0;
    while (spent < SLICE_MS) {
      const step = search.next();
      if (step.done === true) {
        return { isDone: true, result: step.value };
      }
      state = step.value;
      spent = now() - started;
    }
    worked += spent;
    if (state !== null) {
      onState?.(state);
    }
    // oxlint-disable-next-line no-await-in-loop -- the turns between slices are the point
    await nextTurn();
  }
  return { isDone: false, state };
};
