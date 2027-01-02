/** How columns match what a filter or a search box holds. */
import { matchesSearch } from "./team-model.ts";

interface ValueRow {
  getValue: (columnId: string) => unknown;
}

const valuesIn = (row: ValueRow, columnId: string): unknown[] => {
  const values = row.getValue(columnId);
  return Array.isArray(values) ? values : [];
};

/** Every chosen value is there: an item with both crit chance and crit damage. */
export const hasAll = (
  row: ValueRow,
  columnId: string,
  chosen: readonly string[]
): boolean => {
  const values = valuesIn(row, columnId);
  return chosen.every((value) => values.includes(value));
};

/** At least one chosen value is there. */
export const hasAny = (
  row: ValueRow,
  columnId: string,
  chosen: readonly string[]
): boolean => {
  const values = valuesIn(row, columnId);
  return chosen.some((value) => values.includes(value));
};

/** Every word of the search is in the column's text. */
export const matchesText = (
  row: ValueRow,
  columnId: string,
  query: string
): boolean => matchesSearch(String(row.getValue(columnId)), query);
