"use client";

import { Button } from "@hoh-tools/ui/components/button";
import { SidewaysScrollArea } from "@hoh-tools/ui/components/scroll-area";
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
import type { Column, Row, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useId,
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

/** Over the cells that scroll under it, so with the row's background, hovered or not. */
const PINNED_CLASS = [
  "bg-background sticky z-1 transition-colors",
  "group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))]",
  "group-has-aria-expanded/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))]",
].join(" ");

/** On the pinned header cells too: their background covers the header's own. */
const HEADER_LINE = "shadow-[inset_0_-1px_0_var(--border)]";

const isPinned = <TData extends RowData>(
  column: Column<DataTableFeatures, TData>
): boolean => column.getIsPinned() === "start";

const cellClassName = <TData extends RowData>(
  column: Column<DataTableFeatures, TData>
): string =>
  cn(
    "overflow-hidden",
    column.columnDef.meta?.className,
    isPinned(column) && PINNED_CLASS,
    isPinned(column) &&
      column.getIsLastColumn("start") &&
      "in-data-widened:border-r"
  );

/** Where a pinned column stays; the columns before it are as wide as their `size`. */
const pinnedStyle = <TData extends RowData>(
  column: Column<DataTableFeatures, TData>
): CSSProperties | undefined =>
  isPinned(column) ? { insetInlineStart: column.getStart("start") } : undefined;

export const DataTableCells = <TData extends RowData>({
  row,
}: {
  row: DataTableRow<TData>;
}) =>
  row.getVisibleCells().map((cell) => (
    <TableCell
      className={cellClassName(cell.column)}
      key={cell.id}
      style={pinnedStyle(cell.column)}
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
  className,
  row,
  ...props
}: DataTableRowProps<TData>) => (
  <TableRow {...props} className={cn("group/row", className)}>
    <DataTableCells row={row} />
  </TableRow>
);

interface LineProps<TData extends RowData> {
  className: string | undefined;
  /** The columns shown: a row is the same object whichever they are. */
  columnsKey: string;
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

const headStyle = <TData extends RowData>(
  column: Column<DataTableFeatures, TData>,
  isWidened: boolean
): CSSProperties => {
  // The last pinned column has no width, so that it takes the room the others leave.
  const isFixed = isWidened && !column.getIsLastColumn("start");
  return {
    ...pinnedStyle(column),
    "--column-size": `${column.getSize()}px`,
    width: isFixed ? column.getSize() : undefined,
  } as CSSProperties;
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
  isWidened = false,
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
  /**
   * Gives every column its `size` whatever its classes say, and scrolls sideways when they don't
   * fit. The columns pinned at the start stay; the last of them takes the room that is left.
   */
  isWidened?: boolean;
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
  const columns = table.getVisibleLeafColumns();
  const columnsKey = columns.map(({ id }) => id).join(" ");
  const headerStyle: CSSProperties = { top: headerTop };

  return (
    <SidewaysScrollArea
      isEnabled={isWidened}
      startInset={table.getStartTotalSize()}
    >
      <table
        aria-label={ariaLabel}
        aria-rowcount={lines.length + 1}
        className={TABLE_CLASS}
        data-slot="table"
        data-widened={isWidened || undefined}
        style={isWidened ? { minWidth: table.getTotalSize() } : undefined}
      >
        <TableHeader
          className={cn(
            "bg-background sticky z-10 [&_tr]:border-b-0",
            HEADER_LINE,
            headerClassName
          )}
          style={headerStyle}
        >
          {table.getHeaderGroups().map((group) => (
            <TableRow aria-rowindex={1} key={group.id}>
              {group.headers.map((header) => (
                <TableHead
                  aria-sort={getAriaSort(table.state.sorting, header.column.id)}
                  className={cn(
                    cellClassName(header.column),
                    isPinned(header.column) && [HEADER_LINE, headerClassName]
                  )}
                  key={header.id}
                  style={headStyle(header.column, isWidened)}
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
                  <td
                    colSpan={columns.length}
                    style={{ height: entry.height }}
                  />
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
                columnsKey={columnsKey}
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
                <td className="bg-muted/30 p-2" colSpan={columns.length}>
                  <div className="sticky start-2 w-fit max-w-[calc(100cqi-(--spacing(4)))]">
                    {renderDetail?.(row.original)}
                  </div>
                </td>
              </tr>
            );
          })}
        </TableBody>
      </table>
    </SidewaysScrollArea>
  );
};
