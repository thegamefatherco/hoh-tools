/** Turns the game's ability descriptions into plain text. */
import type { Loca } from "./lib.ts";

interface RawParameter {
  type?: string;
  value?: number;
}

export interface RawAbility {
  description_loca_key?: string;
  description_parameters?: Record<string, RawParameter>;
  id: string;
}

const PERCENT = 100;
const MAX_DIGITS = 2;
/** "Shield" in front of its description. */
const LABEL =
  /<style=ability_label>(?<label>.*?)<\/style>(?=<style=ability_desc>)/gu;
/** Where one description ends and the next label or description starts. */
const NEXT_PART = /<\/style>(?=<style=ability_(?:label|desc)>)/gu;
const TAG = /<[^>]*>/gu;
const PLACEHOLDER = /\{(?<name>[^}]+)\}/gu;
const SPACES = /\s+/gu;
const BAR = /\s*\|\s*/gu;
const SPACE_BEFORE_COLON = /\s+:/gu;

const rounded = (value: number): string =>
  Number(value.toFixed(MAX_DIGITS)).toString();

const parameterText = ({ type, value = 0 }: RawParameter): string => {
  if (type === "percentage") {
    return `${rounded(value * PERCENT)}%`;
  }
  if (type === "duration") {
    return `${rounded(value)}s`;
  }
  if (type === "number") {
    return rounded(value);
  }
  throw new Error(`Unsupported description parameter ${type}`);
};

/** Removes rich-text tags; line breaks become spaces. */
export const plainText = (text: string): string =>
  text
    .replaceAll("<br>", " ")
    .replaceAll(TAG, "")
    .replaceAll(SPACES, " ")
    .replaceAll(BAR, " | ")
    .replaceAll(SPACE_BEFORE_COLON, ":")
    .trim();

/** "Shield: Increases Shield Points … by 1%", or null for helper abilities without a text. */
export const abilityText = (ability: RawAbility, loca: Loca): string | null => {
  const key = ability.description_loca_key ?? "";
  const template = loca[`Base.AbilityDescriptions.${key}_Name`]?.[0];
  if (template === undefined) {
    return null;
  }
  const filled = template
    .replaceAll(LABEL, "<style=ability_label>$<label>: ")
    .replaceAll(NEXT_PART, ". ")
    .replaceAll(PLACEHOLDER, (_, name: string) => {
      const parameter = ability.description_parameters?.[name];
      if (parameter === undefined) {
        throw new Error(`${ability.id} has no value for {${name}}`);
      }
      return parameterText(parameter);
    });
  return plainText(filled);
};

/** The texts of a list of abilities, joined; "" when none has one. */
export const abilitiesText = (
  ids: readonly string[],
  abilities: ReadonlyMap<string, RawAbility>,
  loca: Loca
): string =>
  ids
    .flatMap((id) => {
      const ability = abilities.get(id);
      if (ability === undefined) {
        throw new Error(`Missing ability ${id}`);
      }
      return abilityText(ability, loca) ?? [];
    })
    .join(" ");
