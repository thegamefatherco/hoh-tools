import {
  automaticColumns,
  hasAddedColumn,
  parseColumnChoices,
  reachedWidth,
  updateChoices,
} from "@hoh-tools/ui/lib/column-choices";
import type {
  ColumnChoices,
  ShownColumns,
} from "@hoh-tools/ui/lib/column-choices";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import { functionalUpdate } from "@tanstack/react-table";
import type { ColumnDef, RowData, Updater } from "@tanstack/react-table";
import { useCallback, useMemo, useState } from "react";

const STORAGE_PREFIX = "hoh-tools.table-columns.";

const loadChoices = (
  name: string,
  columns: Parameters<typeof parseColumnChoices>[1]
): ColumnChoices => {
  try {
    const raw = globalThis.localStorage?.getItem(`${STORAGE_PREFIX}${name}`);
    return parseColumnChoices(JSON.parse(raw ?? "null"), columns);
  } catch {
    // Storage blocked or a damaged entry: start with the automatic columns.
    return {};
  }
};

const saveChoices = (name: string, choices: ColumnChoices): void => {
  try {
    globalThis.localStorage?.setItem(
      `${STORAGE_PREFIX}${name}`,
      JSON.stringify(choices)
    );
  } catch {
    // Storage full or blocked: the choices still hold for this session.
  }
};

export interface ColumnView {
  /** Whether the player added columns the panel has no room for. */
  isWidened: boolean;
  /** For the element that is as wide as the table. */
  ref: (element: HTMLElement | null) => (() => void) | undefined;
  tableOptions: {
    columnVisibility: ShownColumns;
    onColumnVisibilityChange: (updater: Updater<ShownColumns>) => void;
  };
}

/**
 * Which columns of a table show: the ones that fit its width (`meta.showFrom`), and the player's
 * own choices, kept in `localStorage` by the table's `name`. Define `columns` outside the component.
 */
export const useColumnChoices = <TData extends RowData>(
  name: string,
  columns: readonly ColumnDef<DataTableFeatures, TData>[]
): ColumnView => {
  const [width, setWidth] = useState(0);
  const [choices, setChoices] = useState(() => loadChoices(name, columns));
  const automatic = useMemo(
    () => automaticColumns(columns, width),
    [columns, width]
  );
  const columnVisibility = useMemo(
    () => ({ ...automatic, ...choices }),
    [automatic, choices]
  );

  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element === null) {
        return;
      }
      const measure = (): void => {
        setWidth(reachedWidth(columns, element.clientWidth));
      };
      // Now, so that the first picture already has the right columns.
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => {
        observer.disconnect();
      };
    },
    [columns]
  );

  return {
    isWidened: hasAddedColumn(choices, automatic),
    ref,
    tableOptions: {
      columnVisibility,
      onColumnVisibilityChange: (updater) => {
        const next = updateChoices(
          choices,
          automatic,
          functionalUpdate(updater, columnVisibility)
        );
        setChoices(next);
        saveChoices(name, next);
      },
    },
  };
};
