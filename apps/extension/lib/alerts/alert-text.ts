import { cityLabel } from "@hoh-tools/city-layout/label";
import { formatDuration } from "@hoh-tools/events-ui/duration";
import { BUILDING_DATA } from "@hoh-tools/gamedata/buildings";
import type {
  CityTimer,
  TimerKind,
} from "@hoh-tools/gamedata/proto/city-events";

import type { DueGroup } from "./queue-timers";

const NAMES: Readonly<Record<TimerKind, string>> = {
  building: "building",
  expansion: "expansion",
  production: "production",
};
/** Notifications have room for a line or two. */
const MAX_NAMES = 3;
/** What ends sooner than this counts as ready. */
const READY_MS = 30_000;

/** "1 building", "12 productions". */
export const countOf = (kind: TimerKind, count: number): string =>
  `${count} ${NAMES[kind]}${count === 1 ? "" : "s"}`;

export const cityNameOf = (cityId: string | undefined): string =>
  cityId === undefined ? "Your city" : cityLabel(cityId);

/**
 * "Small Home", or "Tailor (Cape)" for a building with a choice of goods. Null for expansions, which
 * have no names, and for timers stored before the extension read names.
 */
export const timerName = ({
  buildingId,
  products,
}: Pick<CityTimer, "buildingId" | "products">): string | null => {
  const name = BUILDING_DATA.buildings[buildingId ?? ""]?.[0];
  if (name === undefined) {
    return null;
  }
  const goods = [
    ...new Set(
      (products ?? []).flatMap((product) => BUILDING_DATA.goods[product] ?? [])
    ),
  ];
  return goods.length === 0 ? name : `${name} (${goods.join(", ")})`;
};

/** "3× Tailor (Cape), 2× Small Home and 4 more", the most frequent first; null without names. */
const namesOf = (items: readonly CityTimer[]): string | null => {
  const counts = new Map<string, number>();
  for (const item of items) {
    const name = timerName(item);
    if (name !== null) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  if (counts.size === 0) {
    return null;
  }
  const shown = [...counts]
    .toSorted(([, left], [, right]) => right - left)
    .slice(0, MAX_NAMES);
  const names = shown.map(([name, count]) =>
    count === 1 ? name : `${count}× ${name}`
  );
  const rest = items.length - shown.reduce((sum, [, count]) => sum + count, 0);
  return rest === 0 ? names.join(", ") : `${names.join(", ")} and ${rest} more`;
};

/** The words of a group's notification. */
export const textOf = (
  { cityId, items, kind }: DueGroup,
  server: string,
  now: number
): { message: string; title: string } => {
  const left = Math.max(...items.map(({ endsAt }) => endsAt)) - now;
  const when = left > READY_MS ? `ready in ${formatDuration(left)}` : "ready";
  const names = namesOf(items);
  const place = `${cityNameOf(cityId)} · ${server}`;
  return {
    message: names === null ? place : `${names}\n${place}`,
    title: `${countOf(kind, items.length)} ${when}`,
  };
};
