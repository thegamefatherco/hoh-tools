"use client";

import { useVirtualGrid } from "@hoh-tools/ui/hooks/use-virtual-grid";
import { useCallback } from "react";
import type { ReactNode } from "react";

/** Takes the place of the items left out of a virtual `<ul>`. */
export const VirtualSpacer = ({ height }: { height: number }) => (
  <li aria-hidden className="col-span-full" style={{ height }} />
);

/** A `<ul>` (list or CSS grid) that renders only the items near the visible part of its ScrollArea. */
export const VirtualList = <Item,>({
  "aria-label": ariaLabel,
  className,
  estimateRowHeight,
  getKey,
  itemClassName,
  items,
  renderItem,
}: {
  "aria-label"?: string;
  /** Sets the columns and gaps, for example "grid gap-2 @xl:grid-cols-2". */
  className?: string;
  /** Used for the rows not measured yet. */
  estimateRowHeight: number;
  /** Define it outside the component, or memoize it. */
  getKey: (item: Item) => string;
  itemClassName?: string;
  items: readonly Item[];
  renderItem: (item: Item) => ReactNode;
}) => {
  const { entries, itemProps, listProps } = useVirtualGrid({
    count: items.length,
    estimateRowHeight,
    getKey: useCallback(
      // The virtualizer can ask for an index of the previous, longer list.
      (index: number) => {
        const item = items[index];
        return item === undefined ? "" : getKey(item);
      },
      [getKey, items]
    ),
  });

  return (
    <ul aria-label={ariaLabel} className={className} {...listProps}>
      {entries.map((entry) => {
        if (entry.kind === "spacer") {
          return <VirtualSpacer height={entry.height} key={entry.key} />;
        }
        const item = items[entry.index];
        return item === undefined ? null : (
          <li
            aria-posinset={entry.index + 1}
            aria-setsize={items.length}
            className={itemClassName}
            key={getKey(item)}
            {...itemProps(entry.index)}
          >
            {renderItem(item)}
          </li>
        );
      })}
    </ul>
  );
};
