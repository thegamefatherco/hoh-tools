"use client";

import { Button } from "@hoh-tools/ui/components/button";
import type { DataTableInstance } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { useDirection } from "@hoh-tools/ui/components/direction";
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedTrigger,
} from "@hoh-tools/ui/components/faceted";
import { getColumnLabel } from "@hoh-tools/ui/lib/column-label";
import { Subscribe } from "@tanstack/react-table";
import type { RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { Settings2 } from "lucide-react";
import * as React from "react";

interface DataTableViewOptionsProps<
  TData extends RowData,
> extends React.ComponentProps<typeof FacetedContent> {
  table: DataTableInstance<TData>;
  disabled?: boolean;
}

/** Shows and hides columns. Renders nothing for a table whose columns all have to stay. */
export function DataTableViewOptions<TData extends RowData>({
  table,
  disabled,
  className,
  ...props
}: DataTableViewOptionsProps<TData>) {
  const dir = useDirection();
  const columns = React.useMemo(
    () =>
      table
        .getAllLeafColumns()
        .filter(
          (column) => column.accessorFn !== undefined && column.getCanHide()
        ),
    [table]
  );
  if (columns.length === 0) {
    return null;
  }

  return (
    <Subscribe source={table.atoms.columnVisibility}>
      {(columnVisibility) => (
        <Faceted
          multiple
          value={columns
            .filter((column) => columnVisibility[column.id] !== false)
            .map((column) => column.id)}
        >
          <FacetedTrigger
            render={
              <Button
                aria-label="View columns"
                size="sm"
                variant="outline"
                disabled={disabled}
              />
            }
          >
            <Settings2 className="text-muted-foreground" />
            View
          </FacetedTrigger>
          <FacetedContent
            aria-label="Columns"
            dir={dir}
            className={cn("w-44", className)}
            {...props}
          >
            <FacetedInput placeholder="Search columns..." />
            <FacetedList>
              <FacetedEmpty>No columns found.</FacetedEmpty>
              <FacetedGroup>
                {columns.map((column) => (
                  <FacetedItem
                    key={column.id}
                    value={column.id}
                    keywords={[getColumnLabel(column)]}
                    onSelect={() => column.toggleVisibility()}
                  >
                    <bdi className="truncate">{getColumnLabel(column)}</bdi>
                    <FacetedItemIndicator />
                  </FacetedItem>
                ))}
              </FacetedGroup>
            </FacetedList>
          </FacetedContent>
        </Faceted>
      )}
    </Subscribe>
  );
}
