/** Which columns of a table show: as many as its width leaves room for, unless the player chose. */

/** Columns the player showed or hid, by id. The others follow the table's width. */
export type ColumnChoices = Readonly<Record<string, boolean>>;

export type ShownColumns = Record<string, boolean>;

interface ChoosableColumn {
  enableHiding?: boolean;
  id?: string;
  meta?: { showFrom?: number };
}

/** For `meta.showFrom`: a column that no width shows by itself. */
export const ONLY_WHEN_CHOSEN = Number.POSITIVE_INFINITY;

/** The columns to show in a table this wide, without any choices. */
export const automaticColumns = (
  columns: readonly ChoosableColumn[],
  width: number
): ShownColumns =>
  Object.fromEntries(
    columns.map(({ id, meta }) => [id ?? "", width >= (meta?.showFrom ?? 0)])
  );

/** The choices after the table shows `next`. One that matches the automatic state is dropped. */
export const updateChoices = (
  choices: ColumnChoices,
  automatic: ShownColumns,
  next: ShownColumns
): ColumnChoices => {
  const updated: Record<string, boolean> = {};
  for (const [id, isAutomatic] of Object.entries(automatic)) {
    const choice = choices[id];
    const isShown = next[id] ?? true;
    if (isShown === (choice ?? isAutomatic)) {
      if (choice !== undefined) {
        updated[id] = choice;
      }
    } else if (isShown !== isAutomatic) {
      updated[id] = isShown;
    }
  }
  return updated;
};

/** Whether the player added a column that the table's width leaves out. */
export const hasAddedColumn = (
  choices: ColumnChoices,
  automatic: ShownColumns
): boolean =>
  Object.entries(choices).some(
    ([id, isShown]) => isShown && automatic[id] === false
  );

/** The widest `showFrom` that a table this wide reaches: nothing changes between two of them. */
export const reachedWidth = (
  columns: readonly ChoosableColumn[],
  width: number
): number =>
  Math.max(
    0,
    ...columns.flatMap(({ meta }) =>
      meta?.showFrom !== undefined && meta.showFrom <= width
        ? [meta.showFrom]
        : []
    )
  );

/** Saved choices, without the columns that are gone or can't be hidden. */
export const parseColumnChoices = (
  value: unknown,
  columns: readonly ChoosableColumn[]
): ColumnChoices => {
  if (typeof value !== "object" || value === null) {
    return {};
  }
  const saved = new Map<string, unknown>(Object.entries(value));
  return Object.fromEntries(
    columns.flatMap(({ enableHiding, id = "" }) => {
      const choice = saved.get(id);
      return enableHiding !== false && typeof choice === "boolean"
        ? [[id, choice]]
        : [];
    })
  );
};
