/**
 * Names written by `scripts/extract/buildings.ts`, apart from the city layout data, which is
 * large. Ids drop their type prefix (`building.Building_`, `production.`).
 */

export interface BuildingData {
  /** [name, type] by building id ("RomanEmpire_Workshop_Tailor_1" → ["Tailor", "workshop"]). */
  buildings: Record<string, [name: string, type: string]>;
  /** "Capital", "Arabia", …: every city of an allied culture counts as that culture. */
  cultures: string[];
  /** What a production makes, by id, for buildings that can make more than one good. */
  goods: Record<string, string>;
  /** Plural names of the building types that produce something, by type. */
  producers: Record<string, string>;
}
