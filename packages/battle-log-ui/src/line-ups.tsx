import { unitName } from "@hoh-tools/battle-log/names";
import type { BattleDetails } from "@hoh-tools/battle-log/record";
import { ItemIcon, RelicIcon } from "@hoh-tools/equipment-ui/icons";
import { attributeName, itemName, rarityName } from "@hoh-tools/equipment/data";
import { relicById } from "@hoh-tools/equipment/relics";
import type {
  BattleGear,
  BattleSquad,
  BattleUnit,
} from "@hoh-tools/gamedata/proto/battle-types";

import { HeroLabel } from "./hero-label.tsx";
import { Section } from "./replay-statistics.tsx";

const GEAR_SIZE = 28;
const RELIC_SIZE = 20;

const gearText = ({ level, main, rarity, set, slot }: BattleGear): string =>
  `${itemName(set, slot)}, ${rarityName(rarity)}, level ${level}, ${attributeName(main)}`;

const Gear = ({ gear }: { gear: readonly BattleGear[] }) => (
  <ul aria-label="Equipment" className="flex flex-wrap gap-1">
    {gear.map((item) => (
      <li
        className="bg-muted relative"
        key={`${item.slot}-${item.set}`}
        title={gearText(item)}
      >
        <ItemIcon set={item.set} size={GEAR_SIZE} slot={item.slot} />
        <span className="sr-only">{gearText(item)}</span>
      </li>
    ))}
  </ul>
);

const HeroDetails = ({ hero }: { hero: BattleUnit }) => {
  const { ascension, awakening, gear, level, relic } = hero;
  const facts = [
    `Level ${level}`,
    ...(ascension > 0 ? [`Ascension ${ascension}`] : []),
    ...(awakening > 0 ? [`Awakening ${awakening}`] : []),
  ];
  return (
    <>
      <span className="font-medium">
        <HeroLabel unitId={hero.id} />
      </span>
      <span className="text-muted-foreground">{facts.join(" · ")}</span>
      {relic !== undefined && (
        <span className="flex items-center gap-1">
          <RelicIcon relic={relic.id} size={RELIC_SIZE} />
          {relicById(relic.id)?.name ?? relic.id}
          <span className="text-muted-foreground">level {relic.level}</span>
        </span>
      )}
      {gear.length > 0 && <Gear gear={gear} />}
    </>
  );
};

const SquadCard = ({ squad: { hero, support } }: { squad: BattleSquad }) => (
  <li className="border-border grid content-start gap-1.5 border p-2">
    {hero !== null && <HeroDetails hero={hero} />}
    {support !== null && (
      <span className={hero === null ? "font-medium" : "text-muted-foreground"}>
        {support.bodies.length > 0 && `${support.bodies.length}× `}
        {unitName(support.id)}, level {support.level}
      </span>
    )}
  </li>
);

const Squads = ({
  squads,
  title,
}: {
  squads: readonly BattleSquad[];
  title: string;
}) => (
  <Section title={title}>
    <ul className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-5">
      {squads.map((squad) => (
        <SquadCard
          key={`${squad.slot}-${squad.hero?.id ?? squad.support?.id}`}
          squad={squad}
        />
      ))}
    </ul>
  </Section>
);

/** Who fought, and what they wore. */
export const LineUps = ({
  details: { own, waves },
}: {
  details: BattleDetails;
}) => (
  <div className="grid gap-5">
    {own.length > 0 && <Squads squads={own} title="Your side" />}
    {waves.map(({ enemies }, index) =>
      enemies.length === 0 ? null : (
        <Squads
          // Waves have nothing else to tell them apart, and never change places.
          // oxlint-disable-next-line no-array-index-key
          key={index}
          squads={enemies}
          title={waves.length === 1 ? "Enemy" : `Enemy, wave ${index + 1}`}
        />
      )
    )}
  </div>
);
