"use client";

import { useDirection } from "@hoh-tools/ui/components/direction";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { getColumnLabel } from "@hoh-tools/ui/lib/column-label";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import { hideColumn } from "@hoh-tools/ui/lib/hide-column";
import { Subscribe } from "@tanstack/react-table";
import type {
  Column,
  RowData,
  SortDirection,
  SortingState,
} from "@tanstack/react-table";
import { cn } from "cn";
import { ChevronDown, ChevronUp, ChevronsUpDown, EyeOff } from "lucide-react";
import * as React from "react";

interface DataTableColumnHeaderProps<
  TData extends RowData,
  TValue,
> extends React.ComponentProps<typeof DropdownMenuTrigger> {
  column: Column<DataTableFeatures, TData, TValue>;
  label?: string;
}

export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  label = getColumnLabel(column),
  className,
  ...props
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort() && !column.getCanHide()) {
    return (
      <div title={label} className={cn("truncate", className)}>
        {label}
      </div>
    );
  }

  return (
    <Subscribe
      source={column.table.store}
      selector={(state) => ({
        isVisible: state.columnVisibility[column.id] !== false,
        sortDirection: getSortDirection(state.sorting, column.id),
      })}
    >
      {(headerState) => (
        <DataTableColumnHeaderMenu
          column={column}
          label={label}
          className={className}
          isVisible={headerState.isVisible}
          sortDirection={headerState.sortDirection}
          {...props}
        />
      )}
    </Subscribe>
  );
}

interface DataTableColumnHeaderMenuProps<
  TData extends RowData,
  TValue,
> extends DataTableColumnHeaderProps<TData, TValue> {
  label: string;
  isVisible: boolean;
  sortDirection: SortDirection | "none";
}

function DataTableColumnHeaderMenu<TData extends RowData, TValue>({
  column,
  label,
  className,
  isVisible,
  sortDirection,
  ...props
}: DataTableColumnHeaderMenuProps<TData, TValue>) {
  const labelRef = React.useRef<HTMLElement>(null);
  const dir = useDirection();

  function onSortDirectionChange(direction: SortDirection) {
    if (sortDirection === direction) {
      column.clearSorting();
      return;
    }

    column.table.setSorting((prev) => {
      const sort = { id: column.id, desc: direction === "desc" };
      if (!column.getCanMultiSort()) {
        return [sort];
      }
      return [sort, ...prev.filter((item) => item.id !== column.id)].slice(
        0,
        column.table.options.maxMultiSortColCount
      );
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "hover:bg-accent focus:ring-ring data-[state=open]:bg-accent [&_svg]:text-muted-foreground -ms-1.5 flex h-8 max-w-[calc(100%+(--spacing(1.5)))] min-w-0 items-center gap-1.5 rounded-none px-2 py-1.5 focus:ring-1 focus:outline-none rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0",
          className
        )}
        title={label}
        {...props}
      >
        <bdi ref={labelRef} className="truncate">
          {label}
        </bdi>
        {column.getCanSort() &&
          (sortDirection === "desc" ? (
            <ChevronDown />
          ) : sortDirection === "asc" ? (
            <ChevronUp />
          ) : (
            <ChevronsUpDown />
          ))}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        dir={dir}
        align="start"
        className="data-closed:fill-mode-forwards w-28"
      >
        {column.getCanSort() && (
          <>
            <DropdownMenuCheckboxItem
              closeOnClick
              className="[&_svg]:text-muted-foreground"
              checked={sortDirection === "asc"}
              onClick={() => onSortDirectionChange("asc")}
            >
              <ChevronUp />
              Asc
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              closeOnClick
              className="[&_svg]:text-muted-foreground"
              checked={sortDirection === "desc"}
              onClick={() => onSortDirectionChange("desc")}
            >
              <ChevronDown />
              Desc
            </DropdownMenuCheckboxItem>
          </>
        )}
        {column.getCanHide() && (
          <DropdownMenuCheckboxItem
            closeOnClick
            className="[&_svg]:text-muted-foreground"
            checked={!isVisible}
            onClick={() => hideColumn(column, labelRef.current)}
          >
            <EyeOff />
            Hide
          </DropdownMenuCheckboxItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function getSortDirection(
  sorting: SortingState,
  columnId: string
): SortDirection | "none" {
  const sort = sorting.find((sort) => sort.id === columnId);
  if (!sort) {
    return "none";
  }
  return sort.desc ? "desc" : "asc";
}
