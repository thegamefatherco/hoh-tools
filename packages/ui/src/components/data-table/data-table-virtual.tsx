"use client";

import { Button } from "@hoh-tools/ui/components/button";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hoh-tools/ui/components/table";
import type { useDataTable } from "@hoh-tools/ui/hooks/use-data-table";
import { useVirtualGrid } from "@hoh-tools/ui/hooks/use-virtual-grid";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import { getAriaSort } from "@hoh-tools/ui/lib/data-table-utils";
import { tableLines } from "@hoh-tools/ui/lib/virtual-rows";
import { FlexRender } from "@tanstack/react-table";
import type { Row, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type {
  ComponentProps,
  ComponentType,
  CSSProperties,
  ReactNode,
  Ref,
} from "react";

export type DataTableRow<TData extends RowData> = Row<DataTableFeatures, TData>;
export type DataTableInstance<TData extends RowData> = ReturnType<
  typeof useDataTable<TData>
>["table"];

interface Expansion {
  detailId: string | undefined;
  isExpanded: boolean;
  onToggle: () => void;
}

const ExpansionContext = createContext<Expansion | null>(null);

/** Shows or hides the details of the row it is in. */
export const DataTableExpandButton = ({ label }: { label: string }) => {
  const expansion = useContext(ExpansionContext);
  if (expansion === null) {
    return null;
  }
  const { detailId, isExpanded, onToggle: handleToggle } = expansion;
  return (
    <Button
      aria-controls={isExpanded ? detailId : undefined}
      aria-expanded={isExpanded}
      aria-label={label}
      onClick={handleToggle}
      size="icon-xs"
      variant="ghost"
    >
      <ChevronRight
        aria-hidden
        className={cn(
          "transition-transform motion-reduce:transition-none",
          isExpanded && "rotate-90"
        )}
      />
    </Button>
  );
};

export const DataTableCells = <TData extends RowData>({
  row,
}: {
  row: DataTableRow<TData>;
}) =>
  row.getVisibleCells().map((cell) => (
    <TableCell
      className={cn("overflow-hidden", cell.column.columnDef.meta?.className)}
      key={cell.id}
    >
      <FlexRender cell={cell} />
    </TableCell>
  ));

/** What a row component gets; it puts everything but `row` on its `<tr>`. */
export interface DataTableRowProps<TData extends RowData> extends Pick<
  ComponentProps<"tr">,
  "aria-rowindex" | "className"
> {
  "data-index": number;
  "data-item-index": number;
  ref?: Ref<HTMLTableRowElement>;
  row: DataTableRow<TData>;
}

const PlainRow = <TData extends RowData>({
  row,
  ...props
}: DataTableRowProps<TData>) => (
  <TableRow {...props}>
    <DataTableCells row={row} />
  </TableRow>
);

interface LineProps<TData extends RowData> {
  className: string | undefined;
  detailId: string;
  index: number;
  isExpandable: boolean;
  isExpanded: boolean;
  measureRef: ((element: HTMLElement | null) => void) | undefined;
  onToggle: (rowId: string) => void;
  row: DataTableRow<TData>;
  rowComponent: ComponentType<DataTableRowProps<TData>> | undefined;
}

const RowLineBase = <TData extends RowData>({
  className,
  detailId,
  index,
  isExpandable,
  isExpanded,
  measureRef,
  onToggle,
  row,
  rowComponent: RowComponent = PlainRow,
}: LineProps<TData>) => {
  const expansion = useMemo(
    () =>
      isExpandable
        ? {
            detailId,
            isExpanded,
            onToggle: () => {
              onToggle(row.id);
            },
          }
        : null,
    [detailId, isExpandable, isExpanded, onToggle, row.id]
  );
  return (
    <ExpansionContext.Provider value={expansion}>
      <RowComponent
        aria-rowindex={index + 2}
        className={className}
        data-index={index}
        data-item-index={index}
        ref={measureRef}
        row={row}
      />
    </ExpansionContext.Provider>
  );
};
// Scrolling renders the table on every new row: the ones already there stay as they are.
const RowLine = memo(RowLineBase) as typeof RowLineBase;

/**
 * How many columns the container's width leaves in view. A cell that spans more than those would
 * add empty columns to the table.
 */
const useShownColumnCount = (
  headerRow: HTMLTableRowElement | null,
  total: number
): number => {
  const [count, setCount] = useState(total);
  useLayoutEffect(() => {
    if (headerRow === null) {
      return;
    }
    const update = (): void => {
      setCount(
        [...headerRow.cells].filter((cell) => cell.offsetParent !== null).length
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(headerRow);
    return () => {
      observer.disconnect();
    };
  }, [headerRow]);
  return count;
};

const TABLE_CLASS = [
  "w-full table-fixed text-xs",
  // The lines belong to the cells: collapsed ones would stay behind when a row is dragged.
  "border-separate border-spacing-0 [&_tbody>tr:not([aria-hidden])>td]:border-b",
  // Controls focused under the sticky header scroll clear of it.
  "[&_tbody_:is(button,input,select,[role=checkbox])]:scroll-mt-24",
].join(" ");

/**
 * A Dice UI data table that renders only the rows near the visible part of the scroll area around
 * it, so it has no pages. Set the columns' widths with `meta.className`.
 */
export const DataTableVirtual = <TData extends RowData>({
  "aria-label": ariaLabel,
  estimateRowHeight,
  headerClassName,
  headerTop = 0,
  keepKey,
  renderDetail,
  rowClassName,
  rowComponent,
  table,
}: {
  "aria-label": string;
  /** Used for the rows not measured yet. */
  estimateRowHeight: number;
  /** Give the header the background it scrolls over, when that isn't the page's. */
  headerClassName?: string;
  /** Height of what sticks above the header, in pixels. */
  headerTop?: number;
  /** A row to keep rendered while it is out of view, such as one being dragged. */
  keepKey?: string | null;
  /** Shown under a row once its `DataTableExpandButton` is pressed. */
  renderDetail?: (row: TData) => ReactNode;
  rowClassName?: (row: TData) => string | undefined;
  /** Define it outside the component. */
  rowComponent?: ComponentType<DataTableRowProps<TData>>;
  table: DataTableInstance<TData>;
}) => {
  const tableId = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = useCallback((rowId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(rowId)) {
        next.add(rowId);
      }
      return next;
    });
  }, []);

  // Filtered and sorted, before pagination.
  const { rows } = table.getSortedRowModel();
  const lines = useMemo(
    () =>
      tableLines(
        rows.map(({ id }) => id),
        expanded
      ),
    [expanded, rows]
  );
  const { entries, itemProps, listProps } = useVirtualGrid({
    count: lines.length,
    estimateRowHeight,
    getKey: useCallback((index: number) => lines[index]?.key ?? "", [lines]),
    keepKey,
  });
  const [headerRow, setHeaderRow] = useState<HTMLTableRowElement | null>(null);
  const columnCount = useShownColumnCount(
    headerRow,
    table.getVisibleLeafColumns().length
  );
  const headerStyle: CSSProperties = { top: headerTop };

  return (
    <table
      aria-label={ariaLabel}
      aria-rowcount={lines.length + 1}
      className={TABLE_CLASS}
      data-slot="table"
    >
      <TableHeader
        className={cn(
          "bg-background sticky z-10 shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0",
          headerClassName
        )}
        style={headerStyle}
      >
        {table.getHeaderGroups().map((group) => (
          <TableRow aria-rowindex={1} key={group.id} ref={setHeaderRow}>
            {group.headers.map((header) => (
              <TableHead
                aria-sort={getAriaSort(table.state.sorting, header.column.id)}
                className={cn(
                  "overflow-hidden",
                  header.column.columnDef.meta?.className
                )}
                key={header.id}
              >
                <FlexRender header={header} />
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody {...listProps}>
        {entries.map((entry) => {
          if (entry.kind === "spacer") {
            return (
              <tr aria-hidden key={entry.key}>
                {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a blank row */}
                <td colSpan={columnCount} style={{ height: entry.height }} />
              </tr>
            );
          }
          const line = lines[entry.index];
          const row = rows[line?.row ?? -1];
          if (line === undefined || row === undefined) {
            return null;
          }
          const { ref } = itemProps(entry.index);
          const detailId = `${tableId}-${row.id}`;
          return line.kind === "row" ? (
            <RowLine
              className={rowClassName?.(row.original)}
              detailId={detailId}
              index={entry.index}
              isExpandable={renderDetail !== undefined}
              isExpanded={expanded.has(row.id)}
              key={line.key}
              measureRef={ref}
              onToggle={toggle}
              row={row}
              rowComponent={rowComponent}
            />
          ) : (
            <tr
              aria-rowindex={entry.index + 2}
              data-index={entry.index}
              data-item-index={entry.index}
              id={detailId}
              key={line.key}
              ref={ref}
            >
              <td className="bg-muted/30 p-2" colSpan={columnCount}>
                {renderDetail?.(row.original)}
              </td>
            </tr>
          );
        })}
      </TableBody>
    </table>
  );
};
