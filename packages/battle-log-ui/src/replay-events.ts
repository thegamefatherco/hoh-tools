import { abilityName, unitName } from "@hoh-tools/battle-log/names";
import { sideOf, squadKey } from "@hoh-tools/battle-log/replay-stats";
import type { Side } from "@hoh-tools/battle-log/replay-stats";
import type { Timeline } from "@hoh-tools/battle-log/timeline";
import type { ControlEffect } from "@hoh-tools/gamedata/proto/battle-replay";

/** The moments of a recording worth telling, in words. */

export interface Moment {
  at: number;
  key: string;
  kind: "ability" | "control" | "death" | "wave";
  /** Whom it is about; null for a wave. */
  side: Side | null;
  text: string;
}

const CONTROL_TEXT: Readonly<Record<ControlEffect, string>> = {
  charm: "is charmed",
  freeze: "is frozen",
  mind_control: "is mind controlled",
  stun: "is stunned",
  taunt: "is taunted",
};

export const momentsOf = ({ events, units, waves }: Timeline): Moment[] => {
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const nameOf = (id: number | null): string => {
    const unit = id === null ? undefined : unitById.get(id);
    return unit === undefined ? "Somebody" : unitName(unit.unitId);
  };
  const sideFor = (id: number | null): Side | null => {
    const unit = id === null ? undefined : unitById.get(id);
    return unit === undefined ? null : sideOf(unit);
  };
  /** How many soldiers each squad still has. */
  const soldiers = new Map<string, number>();
  for (const unit of units) {
    if (!unit.isHero) {
      const key = squadKey(unit);
      soldiers.set(key, (soldiers.get(key) ?? 0) + 1);
    }
  }
  const heroes = new Map(
    units.filter(({ isHero }) => isHero).map((unit) => [squadKey(unit), unit])
  );
  /** A hero's fall, or the last soldier's of a squad; one soldier of many isn't worth a line. */
  const fallText = (id: number): string | null => {
    const unit = unitById.get(id);
    if (unit === undefined || unit.isHero) {
      return `${nameOf(id)} falls`;
    }
    const key = squadKey(unit);
    const left = (soldiers.get(key) ?? 1) - 1;
    soldiers.set(key, left);
    if (left > 0) {
      return null;
    }
    const hero = heroes.get(key);
    const name = unitName(unit.unitId);
    return hero === undefined
      ? `The last ${name} falls`
      : `${unitName(hero.unitId)} loses the last ${name}`;
  };

  const moments: Moment[] =
    waves.length < 2
      ? []
      : waves.map(({ start }, index) => ({
          at: start,
          key: `wave-${index}`,
          kind: "wave",
          side: null,
          text: `Wave ${index + 1} begins`,
        }));
  for (const [index, event] of events.entries()) {
    const { at, kind } = event;
    const key = `${kind}-${index}`;
    if (kind === "ability") {
      const text = `${nameOf(event.by)} uses ${abilityName(event.ability)}`;
      moments.push({ at, key, kind, side: sideFor(event.by), text });
    } else if (kind === "death") {
      const text = fallText(event.unit);
      if (text !== null) {
        moments.push({ at, key, kind, side: sideFor(event.unit), text });
      }
    } else if (kind === "control" && unitById.get(event.to)?.isHero === true) {
      const text = `${nameOf(event.to)} ${CONTROL_TEXT[event.effect]}`;
      moments.push({ at, key, kind, side: sideFor(event.to), text });
    }
  }
  return moments.toSorted((left, right) => left.at - right.at);
};
