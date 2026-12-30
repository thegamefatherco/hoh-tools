"use client";

import { DataTableFacetedFilter } from "@hoh-tools/ui/components/data-table/data-table-faceted-filter";
import { DataTableSliderFilter } from "@hoh-tools/ui/components/data-table/data-table-slider-filter";
import { Input } from "@hoh-tools/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@hoh-tools/ui/components/input-group";
import { getColumnLabel } from "@hoh-tools/ui/lib/column-label";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import {
  getColumnNumberOptions,
  getColumnSelectOptions,
  getFilterVariant,
  getIsNumberRangeColumn,
} from "@hoh-tools/ui/lib/data-table-utils";
/** The per-column filters of Dice UI's `data-table-toolbar`; `data-table-list-toolbar` arranges them. */
import { Subscribe } from "@tanstack/react-table";
import type { Column, RowData } from "@tanstack/react-table";
import * as React from "react";

const BOOLEAN_OPTIONS = [
  { label: "Yes", value: "true" },
  { label: "No", value: "false" },
];

interface DataTableColumnFilterProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>;
}

/** The filter that suits a column, from its `meta.variant`. */
export function DataTableColumnFilter<TData extends RowData>({
  column,
}: DataTableColumnFilterProps<TData>) {
  const columnMeta = column.columnDef.meta;
  if (!columnMeta?.variant) {
    return null;
  }

  const title = getColumnLabel(column);
  const placeholder = columnMeta.placeholder ?? title;
  const filterVariant = getFilterVariant(columnMeta);

  switch (filterVariant) {
    case "text": {
      return (
        <DataTableFilterInput
          column={column}
          placeholder={placeholder}
          className="w-40 text-ellipsis lg:w-56"
        />
      );
    }

    case "number": {
      if (getIsNumberRangeColumn(column)) {
        return <DataTableSliderFilter column={column} title={title} />;
      }

      return (
        <DataTableFilterInput
          column={column}
          type="number"
          inputMode="numeric"
          placeholder={placeholder}
          unit={getColumnNumberOptions(columnMeta)?.unit}
          className="w-30"
        />
      );
    }

    case "select": {
      return (
        <DataTableFacetedFilter
          column={column}
          title={title}
          options={getColumnSelectOptions(columnMeta)}
          multiple={columnMeta.multiple ?? true}
        />
      );
    }

    case "boolean": {
      return (
        <DataTableFacetedFilter
          column={column}
          title={title}
          options={BOOLEAN_OPTIONS}
        />
      );
    }

    default: {
      return null;
    }
  }
}

interface DataTableFilterInputProps<
  TData extends RowData,
> extends React.ComponentProps<"input"> {
  column: Column<DataTableFeatures, TData>;
  unit?: string;
}

function DataTableFilterInput<TData extends RowData>({
  column,
  type = "text",
  unit,
  className,
  ...props
}: DataTableFilterInputProps<TData>) {
  return (
    <Subscribe
      source={column.table.atoms.columnFilters}
      selector={() => column.getFilterValue()}
    >
      {(filterValue) => {
        const inputProps = {
          type,
          ...props,
          value: readFilterInputValue(filterValue),
          onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
            column.setFilterValue(event.target.value || undefined),
        };

        if (!unit) {
          return <Input {...inputProps} className={className} />;
        }

        return (
          <InputGroup className={className}>
            <InputGroupInput {...inputProps} />
            <InputGroupAddon align="inline-end">
              <InputGroupText>{unit}</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        );
      }}
    </Subscribe>
  );
}

function readFilterInputValue(value: unknown) {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.join(",");
  }

  return "";
}
