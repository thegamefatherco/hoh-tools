import { abilityName, unitName } from "@hoh-tools/battle-log/names";
import {
  boundsOf,
  createStateReader,
  placesAt,
  waveAt,
} from "@hoh-tools/battle-log/timeline";
import type {
  Place,
  Timeline,
  TimelineEvent,
  UnitState,
} from "@hoh-tools/battle-log/timeline";
import type {
  BattleReplay,
  ReplayUnit,
} from "@hoh-tools/gamedata/proto/battle-replay";

/** Draws a moment of a recording from above, the player's side and the enemy in their colours. */

export interface BattlefieldColors {
  background: string;
  enemy: string;
  muted: string;
  own: string;
  text: string;
}

export interface BattlefieldSize {
  height: number;
  width: number;
}

const HERO_RADIUS = 9;
const SOLDIER_RADIUS = 5;
const PADDING = 34;
const BAR_WIDTH = { hero: 30, soldier: 14 };
const BAR_HEIGHT = 3;
const LINE_WIDTH = 2;
const FULL_CIRCLE = Math.PI * 2;
/** How long something stays visible, in milliseconds of the battle. */
const SHOT_MS = 200;
const CAST_MS = 1200;
const FALL_MS = 1500;
const CAST_RING = 16;
const LABEL_GAP = 4;

/** What is drawn for a while after it happened. */
const isBrief = ({ kind }: TimelineEvent): boolean =>
  kind === "ability" || kind === "attack" || kind === "death";

export type DrawBattlefield = (
  context: CanvasRenderingContext2D,
  size: BattlefieldSize,
  colors: BattlefieldColors,
  at: number
) => void;

export const createBattlefield = (
  replay: BattleReplay,
  timeline: Timeline,
  /** Puts the player's side on the left, where the attacker is. */
  isMirrored: boolean
): DrawBattlefield => {
  const stateAt = createStateReader(timeline);
  const bounds = boundsOf(replay);
  const brief = timeline.events.filter(isBrief);
  /** Heroes last, so that they are on top of their soldiers. */
  const inOrder = timeline.units.toSorted(
    (one, other) => Number(one.isHero) - Number(other.isHero)
  );
  const unitById = new Map(timeline.units.map((unit) => [unit.id, unit]));

  return (context, { height, width }, colors, at) => {
    const places = placesAt(replay, timeline, at);
    const states = stateAt(at);
    const wave = waveAt(timeline, at);
    const scale = Math.min(
      (width - PADDING * 2) / bounds.width,
      (height - PADDING * 2) / bounds.height
    );
    const left = (width - bounds.width * scale) / 2;
    const top = (height - bounds.height * scale) / 2;
    const toScreen = ({ x, y }: Place): Place => {
      const across = (x - bounds.x) * scale;
      return {
        x: isMirrored ? width - left - across : left + across,
        // The game counts up from the bottom.
        y: height - top - (y - bounds.y) * scale,
      };
    };
    const colorOf = ({ isOwn }: ReplayUnit): string =>
      isOwn ? colors.own : colors.enemy;
    const placeOf = (id: number | null): Place | null => {
      const place = id === null ? undefined : places.get(id);
      return place === undefined ? null : toScreen(place);
    };

    const drawBar = (
      unit: ReplayUnit,
      state: UnitState,
      place: Place
    ): void => {
      if (state.health === null || unit.maxHealth === null) {
        return;
      }
      const barWidth = unit.isHero ? BAR_WIDTH.hero : BAR_WIDTH.soldier;
      const radius = unit.isHero ? HERO_RADIUS : SOLDIER_RADIUS;
      const x = place.x - barWidth / 2;
      const y = place.y - radius - BAR_HEIGHT - LABEL_GAP;
      context.fillStyle = colors.muted;
      context.globalAlpha = 0.35;
      context.fillRect(x, y, barWidth, BAR_HEIGHT);
      context.globalAlpha = 1;
      context.fillStyle = colorOf(unit);
      context.fillRect(
        x,
        y,
        barWidth * (state.health / unit.maxHealth),
        BAR_HEIGHT
      );
    };

    const drawUnit = (unit: ReplayUnit): void => {
      const place = placeOf(unit.id);
      const state = states.get(unit.id);
      if (place === null || state === undefined || !state.isAlive) {
        return;
      }
      const radius = unit.isHero ? HERO_RADIUS : SOLDIER_RADIUS;
      context.beginPath();
      context.arc(place.x, place.y, radius, 0, FULL_CIRCLE);
      context.fillStyle = colorOf(unit);
      context.fill();
      // A ring of the background keeps overlapping units apart.
      context.lineWidth = LINE_WIDTH;
      context.strokeStyle = colors.background;
      context.stroke();
      if (state.control.size > 0) {
        context.beginPath();
        context.setLineDash([3, 3]);
        context.arc(place.x, place.y, radius + LINE_WIDTH * 2, 0, FULL_CIRCLE);
        context.strokeStyle = colors.text;
        context.stroke();
        context.setLineDash([]);
      }
      drawBar(unit, state, place);
      if (unit.isHero) {
        context.fillStyle = colors.text;
        context.textAlign = "center";
        context.textBaseline = "top";
        context.fillText(
          unitName(unit.unitId),
          place.x,
          place.y + radius + LABEL_GAP
        );
      }
    };

    const drawShot = (from: number | null, to: number, age: number): void => {
      const start = placeOf(from);
      const end = placeOf(to);
      const shooter = from === null ? undefined : unitById.get(from);
      if (start === null || end === null || shooter === undefined) {
        return;
      }
      const done = age / SHOT_MS;
      const tip = {
        x: start.x + (end.x - start.x) * done,
        y: start.y + (end.y - start.y) * done,
      };
      context.beginPath();
      context.moveTo(
        start.x + (end.x - start.x) * Math.max(0, done - 0.35),
        start.y + (end.y - start.y) * Math.max(0, done - 0.35)
      );
      context.lineTo(tip.x, tip.y);
      context.lineWidth = LINE_WIDTH;
      context.strokeStyle = colorOf(shooter);
      context.stroke();
    };

    const drawCast = (
      by: number | null,
      ability: string,
      age: number
    ): void => {
      const place = placeOf(by);
      const caster = by === null ? undefined : unitById.get(by);
      if (place === null || caster === undefined) {
        return;
      }
      const share = age / CAST_MS;
      context.globalAlpha = 1 - share;
      context.beginPath();
      context.arc(
        place.x,
        place.y,
        HERO_RADIUS + CAST_RING * share,
        0,
        FULL_CIRCLE
      );
      context.lineWidth = LINE_WIDTH;
      context.strokeStyle = colorOf(caster);
      context.stroke();
      context.globalAlpha = 1;
      if (caster.isHero) {
        context.fillStyle = colors.text;
        context.textAlign = "center";
        context.textBaseline = "bottom";
        context.fillText(
          abilityName(ability),
          place.x,
          place.y - HERO_RADIUS - BAR_HEIGHT - LABEL_GAP * 2
        );
      }
    };

    const drawFall = (id: number, age: number): void => {
      const place = placeOf(id);
      const unit = unitById.get(id);
      if (place === null || unit === undefined) {
        return;
      }
      const arm = unit.isHero ? HERO_RADIUS - 2 : SOLDIER_RADIUS - 1;
      context.globalAlpha = 1 - age / FALL_MS;
      context.beginPath();
      context.moveTo(place.x - arm, place.y - arm);
      context.lineTo(place.x + arm, place.y + arm);
      context.moveTo(place.x + arm, place.y - arm);
      context.lineTo(place.x - arm, place.y + arm);
      context.lineWidth = LINE_WIDTH;
      context.strokeStyle = colorOf(unit);
      context.stroke();
      context.globalAlpha = 1;
    };

    context.clearRect(0, 0, width, height);
    for (const unit of inOrder) {
      if (unit.wave === 0 || unit.wave === wave) {
        drawUnit(unit);
      }
    }
    for (const event of brief) {
      const age = at - event.at;
      if (age < 0) {
        break;
      }
      if (event.kind === "attack" && age < SHOT_MS) {
        drawShot(event.from, event.to, age);
      } else if (event.kind === "ability" && age < CAST_MS) {
        drawCast(event.by, event.ability, age);
      } else if (event.kind === "death" && age < FALL_MS) {
        drawFall(event.unit, age);
      }
    }
  };
};
