import { EVENT_DATA } from "@hoh-tools/gamedata/events";
import type {
  PortalPromotion,
  PullPoints,
} from "@hoh-tools/gamedata/proto/event-details";
import { REWARD_DATA } from "@hoh-tools/gamedata/rewards";
import type { Portal } from "@hoh-tools/gamedata/rewards";

import type { CalendarEvent } from "./event-model.ts";

/** What an event changes about the portals, the way the game tells it. */

export interface PortalChanges {
  /** The game's own words, for what isn't active yet. */
  description: string | null;
  /** Whether the chances are still to come. */
  isPending: boolean;
  /** The portals it is about, without those that look the same. */
  portals: Portal[];
  promotions: PortalPromotion[];
  /** The names of the portals that give points, by the points for one pull. */
  pullPoints: { names: string[]; points: number }[];
}

const portalsOf = (ids: readonly string[]): Portal[] => [
  ...new Map(
    ids.flatMap((id) => {
      const portal = REWARD_DATA.portals[id];
      return portal === undefined ? [] : [[JSON.stringify(portal), portal]];
    })
  ).values(),
];

/** Portals with the same points together, the best first. */
const pointsByPortal = (
  pullPoints: readonly PullPoints[]
): PortalChanges["pullPoints"] => {
  const byPoints = new Map<number, Map<string, string>>();
  for (const { points, portals } of pullPoints) {
    const names = byPoints.get(points) ?? new Map<string, string>();
    for (const id of portals) {
      const name = REWARD_DATA.portals[id]?.name;
      // The game writes some names with and without capitals.
      if (name !== undefined && !names.has(name.toLowerCase())) {
        names.set(name.toLowerCase(), name);
      }
    }
    byPoints.set(points, names);
  }
  return [...byPoints]
    .filter(([, names]) => names.size > 0)
    .map(([points, names]) => ({ names: [...names.values()], points }))
    .toSorted((left, right) => right.points - left.points);
};

/** Null for events that have nothing to do with portals. */
export const portalChanges = (event: CalendarEvent): PortalChanges | null => {
  const { portals = [], promotions = [], pullPoints = [] } = event;
  if (portals.length + promotions.length + pullPoints.length === 0) {
    return null;
  }
  const isPending = promotions.some(({ isActive }) => !isActive);
  return {
    description: isPending
      ? (EVENT_DATA.descriptions[event.definitionId] ?? null)
      : null,
    isPending,
    portals: portalsOf([
      ...portals,
      ...promotions.flatMap((promotion) => promotion.portals),
    ]),
    promotions,
    pullPoints: pointsByPortal(pullPoints),
  };
};

/** "If a hero of the same star rating isn't a featured one, the next one is." */
export const guaranteeText = ({
  featured,
  guaranteedAfter,
}: PortalPromotion): string | null => {
  if (guaranteedAfter === 0) {
    return null;
  }
  const noun = featured[0]?.kind === "relic" ? "relic" : "hero";
  return guaranteedAfter === 1
    ? `If the first ${noun} of the same star rating isn't a featured one, the next is guaranteed to be.`
    : `After ${guaranteedAfter} ${noun === "hero" ? "heroes" : "relics"} of the same star rating that aren't featured, the next is guaranteed to be.`;
};
