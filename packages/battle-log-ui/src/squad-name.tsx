import type { Side } from "@hoh-tools/battle-log/replay-stats";

import { HeroLabel } from "./hero-label.tsx";
import { SideDot } from "./side-dot.tsx";

/** A squad with the colour of its side. */
export const SquadName = ({
  heroId,
  name,
  side,
}: {
  /** Null for soldiers without a hero. */
  heroId: string | null;
  name: string;
  side: Side;
}) => (
  <span className="flex min-w-0 items-center gap-1.5">
    <SideDot side={side} />
    {heroId === null ? (
      <span className="truncate">{name}</span>
    ) : (
      <HeroLabel unitId={heroId} />
    )}
  </span>
);
