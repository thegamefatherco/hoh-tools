/** A measured row of a virtual list, in pixels from the top of the list. */
export interface VirtualRow {
  end: number;
  index: number;
  start: number;
}

/** What to render: an item, or a blank block as high as the rows left out. */
export type GridEntry =
  | { height: number; key: string; kind: "spacer" }
  | { index: number; kind: "item" };

export interface GridShape {
  columns: number;
  count: number;
  /** Space between rows. */
  gap: number;
  /** Height of the whole list, rendered or not. */
  total: number;
}

export const rowCountOf = (count: number, columns: number): number =>
  Math.ceil(count / columns);

/**
 * The items of `rows` in order, with a spacer wherever rows are left out. The entries go in a
 * normal CSS grid, so each spacer leaves room for the grid's own gap next to it.
 */
export const gridEntries = (
  rows: readonly VirtualRow[],
  { columns, count, gap, total }: GridShape
): GridEntry[] => {
  const entries: GridEntry[] = [];
  /** Where the next entry starts. */
  let cursor = 0;
  for (const row of rows) {
    if (row.start > cursor) {
      entries.push({
        height: Math.max(0, row.start - gap - cursor),
        key: `before-${row.index}`,
        kind: "spacer",
      });
    }
    const first = row.index * columns;
    const last = Math.min(first + columns, count);
    for (let index = first; index < last; index += 1) {
      entries.push({ index, kind: "item" });
    }
    cursor = row.end + gap;
  }
  if (total > cursor) {
    entries.push({ height: total - cursor, key: "after", kind: "spacer" });
  }
  return entries;
};

/** Row indexes to render: the visible ones plus the ones to keep, in order. */
export const mergeIndexes = (
  visible: readonly number[],
  kept: readonly number[],
  count: number
): number[] =>
  [
    ...new Set([
      ...visible,
      ...kept.filter((index) => index >= 0 && index < count),
    ]),
  ].toSorted((left, right) => left - right);

/** Base UI's shape for grouped options. */
export interface OptionGroup<Item> {
  items: readonly Item[];
  value: string;
}

export type OptionRow<Item> =
  | { index: number; item: Item; kind: "option" }
  | { kind: "label"; label: string };

export interface OptionRows<Item> {
  /** Rows that hold a group label, ascending. */
  labelRows: number[];
  /** The row of each option, by option index. */
  optionRows: number[];
  rows: OptionRow<Item>[];
}

const isGroup = <Item>(
  entry: Item | OptionGroup<Item>
): entry is OptionGroup<Item> =>
  typeof entry === "object" &&
  entry !== null &&
  "items" in entry &&
  Array.isArray(entry.items);

/** Options (grouped or not) as one flat list of rows; a group without a name gets no label. */
export const optionRowsOf = <Item>(
  entries: readonly (Item | OptionGroup<Item>)[]
): OptionRows<Item> => {
  const labelRows: number[] = [];
  const optionRows: number[] = [];
  const rows: OptionRow<Item>[] = [];
  const addOption = (item: Item): void => {
    optionRows.push(rows.length);
    rows.push({ index: optionRows.length - 1, item, kind: "option" });
  };
  for (const entry of entries) {
    if (isGroup(entry)) {
      if (entry.value !== "") {
        labelRows.push(rows.length);
        rows.push({ kind: "label", label: entry.value });
      }
      for (const item of entry.items) {
        addOption(item);
      }
    } else {
      addOption(entry);
    }
  }
  return { labelRows, optionRows, rows };
};

/** The label to pin while `firstVisible` is the top row, or null above the first one. */
export const activeLabelRow = (
  labelRows: readonly number[],
  firstVisible: number
): number | null => labelRows.findLast((row) => row <= firstVisible) ?? null;

/** A line of a table: a row, or the details shown under an expanded one. */
export interface TableLine {
  key: string;
  kind: "detail" | "row";
  /** Which row it belongs to. */
  row: number;
}

/** The lines of a table, with a detail line after each expanded row. */
export const tableLines = (
  rowIds: readonly string[],
  expanded: ReadonlySet<string>
): TableLine[] =>
  rowIds.flatMap((id, row): TableLine[] =>
    expanded.has(id)
      ? [
          { key: id, kind: "row", row },
          { key: `${id}:detail`, kind: "detail", row },
        ]
      : [{ key: id, kind: "row", row }]
  );
