import { unitName } from "@hoh-tools/battle-log/names";
import { ClassIcon, ElementIcon } from "@hoh-tools/equipment-ui/icons";
import { colorName, heroById } from "@hoh-tools/equipment/data";

const ICON_SIZE = 16;

/** A hero with their colour and class; soldiers only have a name. */
export const HeroLabel = ({ unitId }: { unitId: string }) => {
  const hero = heroById(unitId);
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      {hero !== undefined && (
        <>
          <ElementIcon
            color={hero.color}
            size={ICON_SIZE}
            title={colorName(hero.color)}
          />
          <ClassIcon
            className="text-muted-foreground"
            classId={hero.class}
            size={ICON_SIZE}
          />
        </>
      )}
      <span className="truncate">{unitName(unitId)}</span>
    </span>
  );
};
