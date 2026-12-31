import { cityLabel } from "@hoh-tools/city-layout/label";
import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";

import type { DueGroup } from "./queue-timers";

const NAMES: Readonly<Record<TimerKind, string>> = {
  building: "building",
  expansion: "expansion",
  production: "production",
};

/** "1 building", "12 productions". */
export const countOf = (kind: TimerKind, count: number): string =>
  `${count} ${NAMES[kind]}${count === 1 ? "" : "s"}`;

/** The words of a group's notification. */
export const textOf = (
  { cityId, count, kind }: DueGroup,
  server: string
): { message: string; title: string } => ({
  message: [
    cityId === undefined ? "Your city" : cityLabel(cityId),
    server,
  ].join(" · "),
  title: `${countOf(kind, count)} ready`,
});
