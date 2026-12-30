import {
  AGE_COUNT,
  DIFFICULTIES,
  encountersOf,
  findEncounter,
  matchEncounter,
  resolveGame,
} from "@hoh-tools/negotiation/data";
import type {
  Difficulty,
  Encounter,
  PoolItem,
} from "@hoh-tools/negotiation/data";
import { codeFromColors, OPEN_SLOT } from "@hoh-tools/negotiation/engine";
import type { Color } from "@hoh-tools/negotiation/engine";
import type { SolveInput, SolveResult } from "@hoh-tools/negotiation/solver";

/** Every negotiation has 5 characters. */
export const CHARACTERS = 5;

export interface Setup {
  /** 0-based age index. */
  age: number;
  difficultyIndex: number;
  encounterKey: string;
}

export interface Turn {
  colors: Color[];
  guess: number[];
}

/** The slots of a turn: what is placed, and the colours marked so far. */
export interface Slots {
  colors: (Color | null)[];
  placement: number[];
}

export type SolverOutcome = SolveResult | { error: string; status: "error" };

export interface SolveRequest {
  generation: number;
  input: SolveInput;
}

/** Where a Treasure Hunt negotiation is: 0-based difficulty, stage and encounter. */
export interface LiveLocation {
  difficulty: number;
  encounter: number;
  stage: number;
}

/**
 * A negotiation as the game reports it (the extension reads it from the game's responses):
 * every turn played so far, each slot with the gift offered and the feedback given.
 */
export interface LiveGame {
  gameId: string;
  /** Null when the negotiation is not a Treasure Hunt encounter. */
  location: LiveLocation | null;
  /** Turns played, in order; each has one result per slot, in slot order. */
  turns: readonly {
    results: readonly { color: Color; giftId: string }[];
  }[];
}

/** Shown when the game's gifts are not in the selected pool. */
export const SYNC_MISMATCH =
  "The game's gifts aren't in this item pool: check the age and the encounter.";

export interface Session {
  /** True while a solver request is outstanding. */
  busy: boolean;
  /** Colour marked on each slot for the current turn. */
  colors: (Color | null)[];
  /** True when the current turn's items and colours were filled from the game. */
  filledFromGame: boolean;
  history: Turn[];
  /** The negotiation running in the game, when it can be read: the session follows it. */
  liveGame: LiveGame | null;
  /** The slots last shown, kept on screen until the next recommendation replaces them. */
  pending: Slots | null;
  /** What the player placed this turn; null until a recommendation arrives. */
  placement: number[] | null;
  /** The latest solver request. Its generation identifies the only valid response. */
  request: SolveRequest;
  result: SolverOutcome | null;
  setup: Setup;
  /** The live game the session follows; a different one starts a new game. */
  syncedGameId: string | null;
  /** Why the live game could not be applied, or null. */
  syncNotice: string | null;
}

export type Action =
  | { index: number; type: "difficulty" }
  | { key: string; type: "encounter" }
  | { age: number; type: "age" }
  | { type: "new-game" }
  | { item: number; slot: number; type: "pick" }
  | { color: Color; slot: number; type: "color" }
  | { type: "all-green" }
  | { type: "submit" }
  | { type: "undo" }
  | { generation: number; result: SolverOutcome; type: "solved" }
  | { game: LiveGame; type: "sync" };

export interface Game {
  difficulty: Difficulty;
  encounter: Encounter;
  pool: PoolItem[];
  /** Turns from the game data (3 in every negotiation). */
  turns: number;
}

export type GameStatus = "lost" | "playing" | "won";

const clampIndex = (
  value: unknown,
  length: number,
  fallback: number
): number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value < length
    ? value
    : fallback;

/** Turns stored or partial setup into a valid one, falling back to defaults. */
export const normalizeSetup = (stored: Partial<Setup> = {}): Setup => {
  const difficultyIndex = clampIndex(
    stored.difficultyIndex,
    DIFFICULTIES.length,
    0
  );
  const difficulty = DIFFICULTIES[difficultyIndex];
  const wanted =
    typeof stored.encounterKey === "string"
      ? findEncounter(stored.encounterKey)
      : undefined;
  const encounter =
    wanted?.difficultyIndex === difficultyIndex
      ? wanted
      : matchEncounter(difficulty, wanted);
  return {
    age: clampIndex(stored.age, AGE_COUNT, 0),
    difficultyIndex,
    encounterKey: encounter?.key ?? "",
  };
};

/** The negotiation a setup points at, with its item pool for the player's age. */
export const describeGame = (setup: Setup): Game => {
  const difficulty = DIFFICULTIES[setup.difficultyIndex];
  const encounter =
    findEncounter(setup.encounterKey) ?? encountersOf(difficulty)[0];
  const game = resolveGame(encounter.gameId, setup.age);
  return {
    difficulty,
    encounter,
    pool: game.pool,
    turns: game.turns,
  };
};

const isAllGreen = (colors: readonly (Color | null)[]): boolean =>
  colors.every((color) => color === "G");

export const gameStatus = (session: Session): GameStatus => {
  const last = session.history.at(-1);
  if (last !== undefined && isAllGreen(last.colors)) {
    return "won";
  }
  return session.history.length >= session.request.input.T ? "lost" : "playing";
};

const buildRequest = (
  setup: Setup,
  history: readonly Turn[],
  generation: number
): SolveRequest => {
  const game = describeGame(setup);
  return {
    generation,
    input: {
      T: game.turns,
      history: history.map((turn) => ({
        code: codeFromColors(turn.colors),
        guess: turn.guess,
      })),
      k: CHARACTERS,
      n: game.pool.length,
    },
  };
};

type Following = Pick<Session, "liveGame" | "syncedGameId">;

const NOT_FOLLOWING: Following = { liveGame: null, syncedGameId: null };

/**
 * Starts a fresh game for a setup. The previous result is dropped right away: it may
 * reference items that do not exist in the new pool.
 */
const restart = (
  setup: Setup,
  previousGeneration: number,
  { liveGame, syncedGameId }: Following,
  pending: Slots | null = null
): Session => ({
  busy: true,
  colors: [],
  filledFromGame: false,
  history: [],
  liveGame,
  pending,
  placement: null,
  request: buildRequest(setup, [], previousGeneration + 1),
  result: null,
  setup,
  syncNotice: null,
  syncedGameId,
});

export const createSession = (stored?: Partial<Setup>): Session =>
  restart(normalizeSetup(stored), 0, NOT_FOLLOWING);

/** The slots on screen now, or the ones already waiting to be replaced. */
const slotsToKeep = ({ colors, pending, placement }: Session): Slots | null =>
  placement === null ? pending : { colors, placement };

/** Recomputes for a changed history, keeping the last analysis on screen meanwhile. */
const replay = (session: Session, history: Turn[]): Session => ({
  ...session,
  busy: true,
  colors: [],
  filledFromGame: false,
  history,
  pending: slotsToKeep(session),
  placement: null,
  request: buildRequest(session.setup, history, session.request.generation + 1),
  syncNotice: null,
});

const lockedSlots = (session: Session): readonly number[] => {
  const { result } = session;
  return result !== null && "locked" in result ? result.locked : [];
};

const isLocked = (session: Session, slot: number): boolean =>
  (lockedSlots(session)[slot] ?? OPEN_SLOT) !== OPEN_SLOT;

const submit = (session: Session): Session => {
  const { placement, colors } = session;
  const marked = colors.filter((color) => color !== null);
  if (
    session.busy ||
    placement === null ||
    marked.length !== placement.length
  ) {
    return session;
  }
  return replay(session, [
    ...session.history,
    { colors: marked, guess: placement },
  ]);
};

/** The setup of a live game's encounter, or the current setup when it can't be found. */
const setupAt = (setup: Setup, location: LiveLocation | null): Setup => {
  if (location === null) {
    return setup;
  }
  const difficulty = DIFFICULTIES.find(
    (candidate) => candidate.difficulty === location.difficulty
  );
  const encounter =
    difficulty === undefined
      ? undefined
      : encountersOf(difficulty).find(
          (candidate) =>
            candidate.stage === location.stage &&
            candidate.encounterId === location.encounter
        );
  if (difficulty === undefined || encounter === undefined) {
    return setup;
  }
  return normalizeSetup({
    ...setup,
    difficultyIndex: difficulty.index,
    encounterKey: encounter.key,
  });
};

const sameItems = <Item>(
  left: readonly Item[],
  right: readonly Item[]
): boolean =>
  left.length === right.length && left.every((item, at) => item === right[at]);

/** Fills the current turn with what the game says was offered and what it answered. */
const fillTurn = (session: Session, game: LiveGame): Session => {
  const turn = game.turns[session.history.length];
  const { placement } = session;
  const canFill =
    turn !== undefined &&
    !session.busy &&
    placement !== null &&
    gameStatus(session) === "playing";
  if (!canFill) {
    return session;
  }
  const { pool } = describeGame(session.setup);
  const items = turn.results.map(({ giftId }) =>
    pool.findIndex((item) => item.giftId === giftId)
  );
  if (items.length !== placement.length || items.includes(-1)) {
    return session.syncNotice === SYNC_MISMATCH
      ? session
      : { ...session, syncNotice: SYNC_MISMATCH };
  }
  const colors = turn.results.map(({ color }) => color);
  const isFilled =
    session.filledFromGame &&
    sameItems(items, placement) &&
    sameItems(colors, session.colors);
  if (isFilled) {
    return session;
  }
  return {
    ...session,
    colors,
    filledFromGame: true,
    placement: items,
    syncNotice: null,
  };
};

/**
 * Follows the game: a new negotiation starts over at its encounter; a played turn fills the
 * current one (once its recommendation arrives) for the player to submit. Idempotent.
 */
const sync = (session: Session, game: LiveGame): Session => {
  if (game.gameId !== session.syncedGameId) {
    return restart(
      setupAt(session.setup, game.location),
      session.request.generation,
      {
        liveGame: game,
        syncedGameId: game.gameId,
      }
    );
  }
  const following =
    session.liveGame === game ? session : { ...session, liveGame: game };
  return fillTurn(following, game);
};

const receive = (
  session: Session,
  generation: number,
  result: SolverOutcome
): Session => {
  // A response to anything but the latest request is stale: drop it.
  if (generation !== session.request.generation) {
    return session;
  }
  const settled = { ...session, busy: false, pending: null, result };
  if (result.status !== "ok" || gameStatus(session) !== "playing") {
    return { ...settled, colors: [], placement: null };
  }
  const next: Session = {
    ...settled,
    colors: result.locked.map((item) => (item === OPEN_SLOT ? null : "G")),
    placement: [...result.guess],
  };
  // The turn's recommendation is ready: fill it if the game already played it.
  return next.liveGame === null ? next : fillTurn(next, next.liveGame);
};

const changeSetup = (session: Session, action: Action): Setup | null => {
  const { setup } = session;
  switch (action.type) {
    case "difficulty": {
      // Keep the same stage and encounter position in the new difficulty.
      return normalizeSetup({ ...setup, difficultyIndex: action.index });
    }
    case "encounter": {
      return normalizeSetup({ ...setup, encounterKey: action.key });
    }
    case "age": {
      return normalizeSetup({ ...setup, age: action.age });
    }
    case "new-game": {
      return setup;
    }
    default: {
      return null;
    }
  }
};

const editTurn = (session: Session, action: Action): Session => {
  const { placement } = session;
  if (placement === null) {
    return session;
  }
  switch (action.type) {
    case "pick": {
      const isValidItem =
        action.item >= 0 && action.item < session.request.input.n;
      if (isLocked(session, action.slot) || !isValidItem) {
        return session;
      }
      return {
        ...session,
        placement: placement.with(action.slot, action.item),
      };
    }
    case "color": {
      if (isLocked(session, action.slot) && action.color !== "G") {
        return session;
      }
      return {
        ...session,
        colors: session.colors.with(action.slot, action.color),
      };
    }
    case "all-green": {
      return { ...session, colors: placement.map((): Color => "G") };
    }
    default: {
      return session;
    }
  }
};

export const reduce = (session: Session, action: Action): Session => {
  const setup = changeSetup(session, action);
  if (setup !== null) {
    // The same setup has the same item pool, so the slots can stay until the new ones arrive.
    const kept = setup === session.setup ? slotsToKeep(session) : null;
    return restart(setup, session.request.generation, session, kept);
  }
  switch (action.type) {
    case "solved": {
      return receive(session, action.generation, action.result);
    }
    case "submit": {
      return submit(session);
    }
    case "sync": {
      return sync(session, action.game);
    }
    case "undo": {
      return session.history.length === 0
        ? session
        : replay(session, session.history.slice(0, -1));
    }
    default: {
      return editTurn(session, action);
    }
  }
};
