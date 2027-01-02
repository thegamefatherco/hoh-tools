import { describe, expect, test } from "bun:test";

import { readReplay } from "@hoh-tools/gamedata/proto/battle-replay";
import type {
  BattleReplay,
  ReplayEvent,
} from "@hoh-tools/gamedata/proto/battle-replay";

import { replayStats } from "../src/replay-stats.ts";
import {
  boundsOf,
  createStateReader,
  createTimeline,
  fromDefense,
  placesAt,
  waveAt,
} from "../src/timeline.ts";
import { REPLAY_BYTES } from "./fixture.ts";

const REPLAY = readReplay(REPLAY_BYTES);
const TIMELINE = createTimeline(REPLAY);
/** The same wave twice. */
const TWICE: BattleReplay = {
  ...REPLAY,
  totals: null,
  waves: [...REPLAY.waves, ...REPLAY.waves],
};

describe("createTimeline", () => {
  test("puts the waves one after the other", () => {
    const timeline = createTimeline(TWICE);
    expect(timeline.waves).toEqual([
      { end: 4000, start: 0 },
      { end: 8000, start: 4000 },
    ]);
    expect(timeline.events.at(-1)?.at).toBe(8000);
    expect([0, 3999, 4000, 9000].map((at) => waveAt(timeline, at))).toEqual([
      0, 0, 1, 1,
    ]);
  });

  test("counts attacks and effects when both are needed for the game's count", () => {
    // 100 + 200 + 100 by attacks, 700 by an ability; the game counted 1100.
    expect(TIMELINE.mismatch).toBeCloseTo(0, 5);
    expect(TIMELINE.health.filter(({ isBasic }) => isBasic)).toHaveLength(4);
  });

  test("counts damage once when the log has it twice", () => {
    const [wave] = REPLAY.waves;
    const doubled = (wave?.events ?? []).flatMap((event): ReplayEvent[] =>
      event.kind === "attack" && event.amount > 0
        ? [
            event,
            {
              ability: null,
              at: event.at,
              change: -event.amount,
              from: event.from,
              isCrit: event.isCrit,
              isDodge: false,
              kind: "health",
              to: event.to,
            },
          ]
        : [event]
    );
    const timeline = createTimeline({
      ...REPLAY,
      waves: [{ duration: 4000, events: doubled, frames: [] }],
    });
    expect(timeline.mismatch).toBeCloseTo(0, 5);
    expect(replayStats(timeline).squads[0]?.dealt).toBe(800);
  });
});

describe("the state at a moment", () => {
  test("follows health, control and deaths", () => {
    const stateAt = createStateReader(TIMELINE);
    expect(stateAt(0).get(1)).toMatchObject({ health: 1000, isAlive: true });
    expect(stateAt(1000).get(2)).toMatchObject({ health: 0, isAlive: false });
    expect(stateAt(2200).get(11)?.control).toEqual(new Set(["stun"]));
    expect(stateAt(3000).get(11)?.control.size).toBe(0);
    expect(stateAt(4000).get(1)?.health).toBe(950);
    expect(stateAt(4000).get(11)?.isAlive).toBe(false);
  });

  test("is the same going back as going there at once", () => {
    const many: BattleReplay = {
      ...REPLAY,
      totals: null,
      waves: Array.from({ length: 200 }, () => REPLAY.waves[0]).flatMap(
        (wave) => wave ?? []
      ),
    };
    const timeline = createTimeline(many);
    const stateAt = createStateReader(timeline);
    stateAt(timeline.duration);
    for (const at of [500_000, 250, 799_000, 1000, 3600]) {
      expect(stateAt(at)).toEqual(createStateReader(timeline)(at));
    }
  });
});

test("everybody moves between two frames", () => {
  const places = placesAt(REPLAY, TIMELINE, 1000);
  expect(places.get(1)).toEqual({ x: 2, y: 5 });
  expect(places.get(11)).toEqual({ x: 15, y: 6 });
  // Gone by the next frame: it stays where it fell.
  expect(places.get(2)).toEqual({ x: 2, y: 5 });
  expect(placesAt(REPLAY, TIMELINE, 4000).get(1)).toEqual({ x: 4, y: 5 });
  expect(boundsOf(REPLAY)).toEqual({ height: 2, width: 20, x: 0, y: 5 });
});

test("turns around for the defender", () => {
  const { series, squads } = replayStats(createTimeline(fromDefense(REPLAY)));
  expect(squads.find(({ side }) => side === "own")?.name).toBe("Odysseus");
  expect(series.at(-1)).toMatchObject({ ownHealth: 0 });
});

describe("replayStats", () => {
  const { kills, matchups, series, squads } = replayStats(TIMELINE);

  test("count what each squad did, by ability", () => {
    const own = squads.find(({ side }) => side === "own");
    expect(own).toMatchObject({
      aliveFor: 4000,
      attacks: 1,
      casts: 1,
      dealt: 800,
      dodged: 1,
      firstCast: 2000,
      healed: 50,
      isAlive: true,
      name: "Hatshepsut",
      taken: 300,
    });
    expect(own?.sources).toEqual([
      { ability: "Hatshepsut_12", dealt: 700, healed: 50 },
      { ability: null, dealt: 100, healed: 0 },
    ]);
  });

  test("count how long somebody couldn't act, and lived", () => {
    const enemy = squads.find(({ side }) => side === "enemy");
    expect(enemy).toMatchObject({
      aliveFor: 3500,
      attacks: 3,
      controlled: 1000,
      crits: 1,
      isAlive: false,
      targets: 2,
    });
  });

  test("say who fell to whom", () => {
    expect(kills).toEqual([
      {
        ability: null,
        at: 1000,
        by: "Odysseus",
        isHero: false,
        name: "Jinete",
        side: "own",
      },
      {
        ability: "Hatshepsut_12",
        at: 3500,
        by: "Hatshepsut",
        isHero: true,
        name: "Odysseus",
        side: "enemy",
      },
    ]);
    expect(matchups).toEqual([
      { from: "own-0-1", hits: 2, to: "enemy-0-5", total: 800 },
      { from: "enemy-0-5", hits: 2, to: "own-0-1", total: 300 },
    ]);
  });

  test("follow both teams over time", () => {
    expect(series[0]).toMatchObject({ enemyHealth: 1, ownHealth: 1 });
    expect(series.at(-1)).toMatchObject({ at: 4000, enemyHealth: 0 });
    expect(series.at(-1)?.ownHealth).toBeCloseTo(950 / 1200, 5);
  });
});
