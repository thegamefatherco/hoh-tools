import {
  buildingCode,
  familyName,
  workshopProduct,
} from "@hoh-tools/city-layout/data";
import type { RawBuilding } from "@hoh-tools/city-layout/data";

const FILE_NAME = /\/(?<name>[^/]+)\.webp$/u;
const LEADING_AVERAGE = /^Average /u;

/**
 * URLs by file name. The bundler of whichever app renders the map emits the files and
 * hands back their final URLs, so no app has to copy them into `public/`.
 */
const urlsByName = (
  modules: Record<string, string>
): ReadonlyMap<string, string> =>
  new Map(
    Object.entries(modules).map(([file, url]) => [
      file.match(FILE_NAME)?.groups?.name ?? file,
      url,
    ])
  );

/** Food, embers and workshop products; built by `bun run build:icons` in city-layout. */
const ICON_URLS = urlsByName(
  import.meta.glob<string>("./assets/icons/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);

const HAPPINESS_URLS = urlsByName(
  import.meta.glob<string>("./assets/happiness/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);

/** The face for a happiness tier 0..3, or null for buildings without happiness. */
export const happinessIconUrl = (tier: number): string | null =>
  HAPPINESS_URLS.get(String(tier)) ?? null;

/** What a map tile shows, besides its happiness face. */
export type TileLabelSpec =
  | {
      /** A short code; `name` explains it in the code key. */
      kind: "code";
      level: number | null;
      name: string;
      text: string;
    }
  | { icon: string; kind: "icon"; level: number | null; name: string }
  | {
      /** Shown above the name (the furnace's embers). */
      icon: string | null;
      kind: "name";
      level: number | null;
      name: string;
      /** Drawn instead when the name would be too small to read. */
      code: string;
    };

/** "Infantry Barracks", "City Hall", "Papyrus Field" (no leading "Average"). */
const shortName = (building: RawBuilding): string =>
  familyName(building).replace(LEADING_AVERAGE, "");

const nameLabel = (
  building: RawBuilding,
  icon: string | null = null
): TileLabelSpec => ({
  code: buildingCode(building),
  icon,
  kind: "name",
  level: building.lv,
  name: shortName(building),
});

const iconLabel = (building: RawBuilding, icon: string): TileLabelSpec => ({
  icon,
  kind: "icon",
  level: building.lv,
  name: shortName(building),
});

/**
 * Homes "H", culture sites "C", farms the food icon, workshops the good their level adds,
 * the furnace embers with its name, everything else its name.
 */
export const tileLabelOf = (
  building: RawBuilding | undefined
): TileLabelSpec => {
  if (building === undefined) {
    return { kind: "code", level: null, name: "Unknown building", text: "?" };
  }
  const { lv: level, t: type } = building;
  if (type === "home") {
    return { kind: "code", level, name: "Home", text: "H" };
  }
  if (type === "cultureSite") {
    return { kind: "code", level, name: "Culture site", text: "C" };
  }
  const food = ICON_URLS.get("food");
  if (type === "farm" && food !== undefined) {
    return iconLabel(building, food);
  }
  if (building.g === "furnace") {
    return nameLabel(building, ICON_URLS.get("embers") ?? null);
  }
  const product = workshopProduct(building);
  const productIcon = product === null ? undefined : ICON_URLS.get(product);
  if (productIcon !== undefined) {
    return iconLabel(building, productIcon);
  }
  return nameLabel(building);
};
