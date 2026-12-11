import fixtureJson from "../fixtures/startup.json" with { type: "json" };
import { heroFromDto, itemFromDto } from "../src/model.ts";
import type {
  EquipmentDtoLike,
  HeroDtoLike,
  OwnedHero,
  OwnedItem,
} from "../src/model.ts";

/** The startup capture cut down by `scripts/build-fixture.ts`. */
export const FIXTURE = fixtureJson as {
  equipments: EquipmentDtoLike[];
  heroes: HeroDtoLike[];
};

export const FIXTURE_ITEMS: readonly OwnedItem[] =
  FIXTURE.equipments.map(itemFromDto);

export const FIXTURE_HEROES: readonly OwnedHero[] =
  FIXTURE.heroes.map(heroFromDto);
