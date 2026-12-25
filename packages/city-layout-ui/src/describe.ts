import {
  categoryName,
  cultureOf,
  limitOf,
  termsOf,
} from "@hoh-tools/city-layout/data";
import type { RawBuilding } from "@hoh-tools/city-layout/data";
import { formatNumber } from "@hoh-tools/city-layout/format";

const PERCENT = 100;

/** "Coins 2,417/h, +2,450/h at 4,900 happiness" / "Culture 5,050 · range 2". */
export const effectText = (
  building: RawBuilding,
  culture?: [number, number] | null
): string => {
  const parts: string[] = [];
  const given = culture ?? cultureOf(building);
  if (given) {
    parts.push(`Culture ${formatNumber(given[1])} · range ${given[0]}`);
  } else if (building.cu === "dyn") {
    parts.push("Culture: enter values");
  }
  const max = building.m ?? 0;
  for (const term of termsOf(building)) {
    const name = categoryName(term.category);
    parts.push(
      term.percent
        ? `${name} ${formatNumber(term.k * max * PERCENT)} at ${formatNumber(max)} happiness`
        : `${name} ${formatNumber(term.base)}/h, +${formatNumber(term.k * max)}/h at ${formatNumber(max)} happiness`
    );
  }
  return parts.join(" · ") || "No culture effect";
};

export const limitText = (building: RawBuilding): string | null => {
  const limit = limitOf(building);
  return limit ? `Limit: ${limit.max} ${limit.label} per city` : null;
};
