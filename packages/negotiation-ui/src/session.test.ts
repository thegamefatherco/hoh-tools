import { describe, expect, test } from "bun:test";

import { DIFFICULTIES, encountersOf } from "@hoh-tools/negotiation/data";
import {
  allSecrets,
  colorsFromCode,
  makeSpace,
  partition,
} from "@hoh-tools/negotiation/engine";
import { OPENINGS } from "@hoh-tools/negotiation/openings";
import { solve } from "@hoh-tools/negotiation/solver";

import {
  CHARACTERS,
  createSession,
  describeGame,
  gameStatus,
  reduce,
  SYNC_MISMATCH,
} from "./session";
import type { Action, LiveGame, Session } from "./session";

const FEUDAL_AGE = 8;
const DIFFICULTY_9 = 8;

/** Answers the session's outstanding request the way the worker would. */
const settle = (session: Session): Session =>
  reduce(session, {
    generation: session.request.generation,
    result: solve({ ...session.request.input, openings: OPENINGS }),
    type: "solved",
  });

const apply = (session: Session, ...actions: Action[]): Session => {
  let next = session;
  for (const action of actions) {
    next = reduce(next, action);
  }
  return next;
};

const encounterWithItems = (stage: number, items: number): string => {
  const found = encountersOf(DIFFICULTIES[DIFFICULTY_9]).find(
    (encounter) =>
      encounter.stage === stage &&
      describeGame({
        age: FEUDAL_AGE,
        difficultyIndex: DIFFICULTY_9,
        encounterKey: encounter.key,
      }).pool.length === items
  );
  if (found === undefined) {
    throw new Error(`No stage ${stage} encounter with ${items} items`);
  }
  return found.key;
};

const start = (): Session =>
  settle(
    createSession({
      age: FEUDAL_AGE,
      difficultyIndex: DIFFICULTY_9,
      encounterKey: encounterWithItems(2, 6),
    })
  );

describe("setup", () => {
  test("defaults and invalid stored values", () => {
    const session = createSession({
      age: 99,
      difficultyIndex: -1,
      encounterKey: "nope",
    });
    expect(session.setup).toEqual({
      age: 0,
      difficultyIndex: 0,
      encounterKey: encountersOf(DIFFICULTIES[0])[0].key,
    });
    expect(session.busy).toBe(true);
    expect(session.result).toBeNull();
  });

  test("changing difficulty keeps the stage and encounter position", () => {
    const { 2: third } = DIFFICULTIES;
    const source = encountersOf(DIFFICULTIES[0]).at(-1);
    const session = apply(
      createSession(),
      { key: source?.key ?? "", type: "encounter" },
      { index: third.index, type: "difficulty" }
    );
    const { encounter } = describeGame(session.setup);
    expect(encounter.difficultyIndex).toBe(third.index);
    expect({
      encounterId: encounter.encounterId,
      stage: encounter.stage,
    }).toEqual({
      encounterId: source?.encounterId ?? -1,
      stage: source?.stage ?? -1,
    });
  });

  test("every negotiation has 5 characters and the game's 3 turns", () => {
    const { input } = createSession().request;
    expect(input.k).toBe(CHARACTERS);
    expect(input.T).toBe(3);
  });
});

describe("slots kept while solving", () => {
  const marked = (): Session =>
    apply(
      start(),
      ...[0, 1, 2, 3, 4].map((slot): Action => ({
        color: slot === 0 ? "O" : "R",
        slot,
        type: "color",
      }))
    );

  test("submit and undo keep the slots on screen until the answer arrives", () => {
    const session = marked();
    const { colors, placement } = session;
    const submitted = reduce(session, { type: "submit" });
    expect(submitted.placement).toBeNull();
    expect(submitted.pending).toEqual({ colors, placement: placement ?? [] });

    const undone = reduce(submitted, { type: "undo" });
    expect(undone.pending).toEqual(submitted.pending);

    const settled = settle(submitted);
    expect(settled.pending).toBeNull();
    expect(settled.placement).not.toBeNull();
  });

  test("a new game with the same setup keeps them, another setup does not", () => {
    const session = marked();
    expect(reduce(session, { type: "new-game" }).pending?.placement).toEqual(
      session.placement ?? []
    );
    expect(
      reduce(session, { key: encounterWithItems(0, 3), type: "encounter" })
        .pending
    ).toBeNull();
    expect(createSession().pending).toBeNull();
  });
});

describe("stale results", () => {
  test("a setup change drops the previous result before the new one arrives", () => {
    const large = encounterWithItems(2, 6);
    const small = encounterWithItems(0, 3);
    const first = settle(
      createSession({
        age: FEUDAL_AGE,
        difficultyIndex: DIFFICULTY_9,
        encounterKey: large,
      })
    );
    expect(first.placement?.length).toBe(5);
    expect(first.request.input.n).toBe(6);

    const switched = reduce(first, { key: small, type: "encounter" });
    expect(switched).toMatchObject({
      busy: true,
      colors: [],
      history: [],
      placement: null,
      result: null,
    });
    expect(switched.request.input.n).toBe(3);
  });

  test("a response for an older request is ignored", () => {
    const large = encounterWithItems(2, 6);
    const small = encounterWithItems(0, 3);
    const first = createSession({
      age: FEUDAL_AGE,
      difficultyIndex: DIFFICULTY_9,
      encounterKey: large,
    });
    const switched = reduce(first, { key: small, type: "encounter" });
    const late = reduce(switched, {
      generation: first.request.generation,
      result: solve({ ...first.request.input, openings: OPENINGS }),
      type: "solved",
    });
    expect(late).toBe(switched);

    const settled = settle(late);
    expect(settled.busy).toBe(false);
    expect(Math.max(...(settled.placement ?? []))).toBeLessThan(3);
  });

  test("a solver error ends the busy state", () => {
    const session = createSession();
    const failed = reduce(session, {
      generation: session.request.generation,
      result: { error: "boom", status: "error" },
      type: "solved",
    });
    expect(failed).toMatchObject({ busy: false, placement: null });
    expect(failed.result?.status).toBe("error");
  });
});

describe("playing", () => {
  test("submit needs a colour on every slot", () => {
    const session = start();
    expect(reduce(session, { type: "submit" })).toBe(session);
    const marked = apply(
      session,
      { color: "R", slot: 0, type: "color" },
      { color: "O", slot: 1, type: "color" },
      { color: "G", slot: 2, type: "color" },
      { color: "R", slot: 3, type: "color" },
      { color: "R", slot: 4, type: "color" }
    );
    const submitted = reduce(marked, { type: "submit" });
    expect(submitted.history).toEqual([
      { colors: ["R", "O", "G", "R", "R"], guess: session.placement ?? [] },
    ]);
    expect(submitted.busy).toBe(true);
    expect(submitted.request.generation).toBe(session.request.generation + 1);
  });

  test("green slots lock: item and colour cannot change", () => {
    const session = start();
    const next = settle(
      apply(
        session,
        { color: "G", slot: 0, type: "color" },
        { color: "R", slot: 1, type: "color" },
        { color: "R", slot: 2, type: "color" },
        { color: "R", slot: 3, type: "color" },
        { color: "R", slot: 4, type: "color" },
        { type: "submit" }
      )
    );
    expect(next.colors).toEqual(["G", null, null, null, null]);
    const lockedItem = next.placement?.[0];
    const edited = apply(
      next,
      { item: 5, slot: 0, type: "pick" },
      { color: "R", slot: 0, type: "color" },
      { item: 5, slot: 1, type: "pick" }
    );
    expect(edited.placement?.[0]).toBe(lockedItem);
    expect(edited.colors[0]).toBe("G");
    expect(edited.placement?.[1]).toBe(5);
  });

  test("all green wins; undo returns to the previous turn", () => {
    const won = settle(
      apply(start(), { type: "all-green" }, { type: "submit" })
    );
    expect(gameStatus(won)).toBe("won");
    expect(won.placement).toBeNull();
    const undone = settle(reduce(won, { type: "undo" }));
    expect(gameStatus(undone)).toBe("playing");
    expect(undone.history).toEqual([]);
    expect(undone.placement).not.toBeNull();
  });

  test("running out of turns loses and reports the remaining combinations", () => {
    let session = start();
    const space = makeSpace(session.request.input.n, CHARACTERS);
    let candidates = allSecrets(space);
    // An adversary: answer every turn with the colours that keep the most combinations.
    while (gameStatus(session) === "playing") {
      const placement = session.placement ?? [];
      let largest: [number, Int32Array] = [0, new Int32Array()];
      for (const part of partition(space, candidates, placement)) {
        if (part[1].length > largest[1].length) {
          largest = part;
        }
      }
      const [code, kept] = largest;
      candidates = kept;
      const colors = colorsFromCode(code, CHARACTERS).map(
        (color, slot): Action => ({ color, slot, type: "color" })
      );
      session = settle(apply(session, ...colors, { type: "submit" }));
    }
    expect(gameStatus(session)).toBe("lost");
    expect(session.history).toHaveLength(3);
    expect(session.result).toMatchObject({
      count: candidates.length,
      status: "over",
    });
    expect(session.placement).toBeNull();
  });

  test("contradictory colours are reported as inconsistent", () => {
    const session = start();
    const [first] = session.placement ?? [];
    // Same item everywhere: orange is impossible when no other slot can differ from green.
    const sameItem = [1, 2, 3, 4].map((slot): Action => ({
      item: first,
      slot,
      type: "pick",
    }));
    const colors = [0, 1, 2, 3, 4].map((slot): Action => ({
      color: slot === 0 ? "O" : "R",
      slot,
      type: "color",
    }));
    const result = settle(
      apply(session, ...sameItem, ...colors, { type: "submit" })
    );
    expect(result.result?.status).toBe("inconsistent");
    expect(result.busy).toBe(false);
  });
});

const giftsOf = (session: Session): string[] =>
  describeGame(session.setup).pool.map((item) => item.giftId);

describe("following the game", () => {
  const target = encounterWithItems(2, 6);
  const encounter = encountersOf(DIFFICULTIES[DIFFICULTY_9]).find(
    (candidate) => candidate.key === target
  );
  if (encounter === undefined) {
    throw new Error("No target encounter");
  }
  const location = {
    difficulty: DIFFICULTIES[DIFFICULTY_9].difficulty,
    encounter: encounter.encounterId,
    stage: encounter.stage,
  };

  /** A live game whose turns offer the given pool items with the given colours. */
  const liveGame = (
    session: Session,
    turns: { colors: string; items: number[] }[]
  ): LiveGame => {
    const gifts = giftsOf(session);
    return {
      gameId: "game-1",
      location,
      turns: turns.map(({ colors, items }) => ({
        results: items.map((item, slot) => ({
          color: colors[slot] as "G" | "O" | "R",
          giftId: gifts[item],
        })),
      })),
    };
  };

  const synced = (): Session =>
    settle(
      reduce(createSession({ age: FEUDAL_AGE }), {
        game: { gameId: "game-1", location, turns: [] },
        type: "sync",
      })
    );

  test("a new game switches to its encounter and starts over", () => {
    const session = reduce(createSession({ age: FEUDAL_AGE }), {
      game: { gameId: "game-1", location, turns: [] },
      type: "sync",
    });
    expect(session.setup).toEqual({
      age: FEUDAL_AGE,
      difficultyIndex: DIFFICULTY_9,
      encounterKey: target,
    });
    expect(session).toMatchObject({
      busy: true,
      history: [],
      syncedGameId: "game-1",
    });
  });

  test("the same game does not start over", () => {
    const session = synced();
    const again = reduce(session, {
      game: { gameId: "game-1", location, turns: [] },
      type: "sync",
    });
    expect(again.request).toBe(session.request);
    expect(again.placement).toEqual(session.placement);
  });

  test("a played turn fills items and colours without submitting", () => {
    const session = synced();
    const game = liveGame(session, [
      { colors: "GORRO", items: [5, 4, 3, 2, 1] },
    ]);
    const filled = reduce(session, { game, type: "sync" });
    expect(filled).toMatchObject({
      colors: ["G", "O", "R", "R", "O"],
      filledFromGame: true,
      history: [],
      placement: [5, 4, 3, 2, 1],
    });
    expect(reduce(filled, { game, type: "sync" })).toBe(filled);
  });

  test("turns are filled one at a time, the next once its recommendation arrives", () => {
    const session = synced();
    const game = liveGame(session, [
      { colors: "RRRRR", items: [0, 0, 1, 1, 2] },
      { colors: "GGRRR", items: [3, 3, 4, 4, 5] },
    ]);
    const first = reduce(session, { game, type: "sync" });
    expect(first.placement).toEqual([0, 0, 1, 1, 2]);

    const submitted = reduce(first, { type: "submit" });
    expect(reduce(submitted, { game, type: "sync" })).toBe(submitted);

    const second = settle(submitted);
    expect(second.history).toHaveLength(1);
    expect(second.placement).toEqual([3, 3, 4, 4, 5]);
    expect(second.colors).toEqual(["G", "G", "R", "R", "R"]);
  });

  test("gifts outside the pool leave the turn alone and say why", () => {
    const session = synced();
    const game: LiveGame = {
      gameId: "game-1",
      location,
      turns: [
        {
          results: [0, 1, 2, 3, 4].map(() => ({
            color: "R" as const,
            giftId: "NegotiationGift_Unknown",
          })),
        },
      ],
    };
    const result = reduce(session, { game, type: "sync" });
    expect(result.placement).toEqual(session.placement);
    expect(result.filledFromGame).toBe(false);
    expect(result.syncNotice).toBe(SYNC_MISMATCH);
  });

  test("a manual setup change keeps following the same game", () => {
    const session = reduce(synced(), { type: "new-game" });
    expect(session.syncedGameId).toBe("game-1");
  });
});

test("a turn played while the solver works is filled when it answers", () => {
  const fresh = createSession({
    age: FEUDAL_AGE,
    difficultyIndex: DIFFICULTY_9,
    encounterKey: encounterWithItems(2, 6),
  });
  const busy = reduce(fresh, {
    game: { gameId: "game-2", location: null, turns: [] },
    type: "sync",
  });
  const gifts = giftsOf(busy);
  const game: LiveGame = {
    gameId: "game-2",
    location: null,
    turns: [
      {
        results: [0, 1, 2, 0, 1].map((item) => ({
          color: "R" as const,
          giftId: gifts[item],
        })),
      },
    ],
  };
  const waiting = reduce(busy, { game, type: "sync" });
  expect(waiting.placement).toBeNull();
  const filled = settle(waiting);
  expect(filled.placement).toEqual([0, 1, 2, 0, 1]);
  expect(filled.filledFromGame).toBe(true);
});
