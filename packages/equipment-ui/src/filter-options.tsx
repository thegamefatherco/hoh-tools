/** The options of the tables' dropdown filters. */
import {
  ATTRIBUTES,
  attributeName,
  CLASS_IDS,
  className,
  colorName,
  HERO_COLORS,
  HEROES,
  heroName,
  RARITIES,
  rarityName,
  SLOT_IDS,
  slotName,
  unitTypeName,
} from "@hoh-tools/equipment/data";
import { TIER_VALUES } from "@hoh-tools/equipment/strength";
import type { ColumnSelectOption } from "@hoh-tools/ui/lib/data-table-types";
import { cn } from "@hoh-tools/ui/lib/utils";

import { PLAN_LABELS } from "./hero-plans.ts";
import { AttributeIcon, ClassIcon, ElementIcon, SlotIcon } from "./icons.tsx";
import { rarityClass } from "./item-card.tsx";

export type FilterOptions = ColumnSelectOption[];

const byLabel = (left: ColumnSelectOption, right: ColumnSelectOption): number =>
  left.label.localeCompare(right.label);

export const CLASS_OPTIONS: FilterOptions = CLASS_IDS.map((classId) => ({
  icon: () => <ClassIcon classId={classId} />,
  label: className(classId),
  value: classId,
}));

export const COLOR_OPTIONS: FilterOptions = HERO_COLORS.map((color) => ({
  icon: () => <ElementIcon color={color} />,
  label: colorName(color),
  value: color,
}));

export const PLAN_OPTIONS: FilterOptions = Object.entries(PLAN_LABELS).map(
  ([value, label]) => ({ label, value })
);

export const TIER_OPTIONS: FilterOptions = Object.entries(TIER_VALUES)
  .toSorted(([, left], [, right]) => right - left)
  .map(([tier]) => ({ label: `Tier ${tier}`, value: tier }));

export const UNIT_TYPE_OPTIONS: FilterOptions = [
  ...new Set(HEROES.map(({ unitType }) => unitType)),
]
  .filter((unitType) => unitType !== "")
  .map((unitType) => ({ label: unitTypeName(unitType), value: unitType }))
  .toSorted(byLabel);

export const HERO_OPTIONS: FilterOptions = HEROES.map(({ id }) => ({
  label: heroName(id),
  value: id,
})).toSorted(byLabel);

export const SLOT_OPTIONS: FilterOptions = SLOT_IDS.map((slot) => ({
  icon: () => <SlotIcon slot={slot} />,
  label: slotName(slot),
  value: slot,
}));

/** Best first. */
export const RARITY_OPTIONS: FilterOptions = RARITIES.map(({ id }) => ({
  icon: () => (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 bg-current", rarityClass(id))}
    />
  ),
  label: rarityName(id),
  value: String(id),
})).toReversed();

export const ATTRIBUTE_OPTIONS: FilterOptions = ATTRIBUTES.map(({ id }) => ({
  icon: () => <AttributeIcon attr={id} />,
  label: attributeName(id),
  value: id,
})).toSorted(byLabel);
