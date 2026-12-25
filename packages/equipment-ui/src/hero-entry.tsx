import {
  className as classLabel,
  heroById,
  heroName,
} from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";

import { formatFit } from "./format.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";

const ICON_SIZE = 16;

/** One hero of a found team: colour, class, name, level and the game's tier. */
export const HeroEntry = ({
  fit,
  hero,
  tier,
}: {
  /** How well the hero's gear fits, when the team was geared. */
  fit?: number;
  hero: OwnedHero;
  tier: string;
}) => {
  const def = heroById(hero.id);
  const gear = fit === undefined ? "" : `, gear fit ${formatFit(fit)}`;
  return (
    <li className="flex items-center gap-1">
      <ElementIcon color={def?.color ?? ""} size={ICON_SIZE} />
      <ClassIcon classId={def?.class ?? ""} size={ICON_SIZE} />
      <span className="sr-only">{classLabel(def?.class ?? "")}</span>
      <span className="font-medium">{heroName(hero.id)}</span>
      <span
        className="text-muted-foreground tabular-nums"
        title={`Level ${hero.level}, tier ${tier} in the game's list for this battle${gear}`}
      >
        Lv {hero.level} · {tier}
      </span>
    </li>
  );
};
