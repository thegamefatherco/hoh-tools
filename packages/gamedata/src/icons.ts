/** Where the copied icon PNGs live, for the features' build-icons scripts (Node/Bun only). */
import path from "node:path";

export type IconFeature =
  | "city-layout"
  | "equipment"
  | "events"
  | "negotiation";

export const iconsDir = (feature: IconFeature): string =>
  path.join(import.meta.dirname, "..", "icons", feature);
