"use client";

import {
  gridEntries,
  mergeIndexes,
  rowCountOf,
} from "@hoh-tools/ui/lib/virtual-rows";
import type { GridEntry } from "@hoh-tools/ui/lib/virtual-rows";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { CSSProperties, FocusEvent } from "react";

const VIEWPORT = '[data-slot="scroll-area-viewport"]';
const OVERSCAN_ROWS = 4;

/** Where a list sits and how its grid is laid out right now. */
interface Placement {
  columns: number;
  gap: number;
  /** From the top of the scroller's content to the top of the list. */
  offset: number;
  scroller: HTMLElement;
}

const viewportsAround = (list: HTMLElement): HTMLElement[] => {
  const viewports: HTMLElement[] = [];
  let viewport = list.parentElement?.closest<HTMLElement>(VIEWPORT);
  while (viewport) {
    viewports.push(viewport);
    viewport = viewport.parentElement?.closest<HTMLElement>(VIEWPORT);
  }
  return viewports;
};

/** The nearest scroll area that overflows. One that fits its content leaves scrolling to the next. */
const scrollerOf = (
  viewports: readonly HTMLElement[]
): HTMLElement | undefined =>
  viewports.find(
    (viewport) => viewport.scrollHeight > viewport.clientHeight + 1
  ) ?? viewports.at(-1);

const placementOf = (
  list: HTMLElement,
  viewports: readonly HTMLElement[]
): Placement | null => {
  const scroller = scrollerOf(viewports);
  if (scroller === undefined) {
    return null;
  }
  const { gridTemplateColumns, rowGap } = getComputedStyle(list);
  return {
    columns:
      gridTemplateColumns === "none"
        ? 1
        : gridTemplateColumns.split(" ").length,
    // "normal" when no gap is set.
    gap: Number(rowGap.replace("px", "")) || 0,
    offset: Math.round(
      list.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
    ),
    scroller,
  };
};

const isSamePlacement = (
  left: Placement | null,
  right: Placement | null
): boolean =>
  left?.columns === right?.columns &&
  left?.gap === right?.gap &&
  left?.offset === right?.offset &&
  left?.scroller === right?.scroller;

const usePlacement = (list: HTMLElement | null): Placement | null => {
  const [placement, setPlacement] = useState<Placement | null>(null);
  useLayoutEffect(() => {
    if (list === null) {
      return;
    }
    const viewports = viewportsAround(list);
    const update = (): void => {
      const next = placementOf(list, viewports);
      setPlacement((current) =>
        isSamePlacement(current, next) ? current : next
      );
    };
    update();
    // The contents resize when anything above the list does, which moves the list.
    const observer = new ResizeObserver(update);
    observer.observe(list);
    for (const viewport of viewports) {
      observer.observe(viewport);
      if (viewport.firstElementChild !== null) {
        observer.observe(viewport.firstElementChild);
      }
    }
    return () => {
      observer.disconnect();
    };
  }, [list]);
  return placement;
};

/** Attributes of a rendered item, so that its row can be measured and kept while focused. */
export interface VirtualItemProps {
  "data-index"?: number;
  "data-item-index": number;
  ref?: (element: HTMLElement | null) => void;
}

export interface VirtualGrid {
  /** What to render, in order: items by index, and spacers for the rows left out. */
  entries: GridEntry[];
  itemProps: (index: number) => VirtualItemProps;
  listProps: {
    onBlur: () => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    ref: (element: HTMLElement | null) => void;
    style: CSSProperties;
  };
}

/** Scrolling corrects itself when a row's real height is known: the browser must not do it too. */
const LIST_STYLE: CSSProperties = { overflowAnchor: "none" };

/**
 * Renders only the rows of a list, CSS grid or table that are near the visible part of the scroll
 * area around it. The columns come from the CSS, and rows may differ in height.
 */
export const useVirtualGrid = ({
  count,
  estimateRowHeight,
  getKey,
  keepKey = null,
}: {
  count: number;
  estimateRowHeight: number;
  /** A stable key per item: heights are remembered by it. Memoize it with the items. */
  getKey: (index: number) => string;
  /** An item to keep rendered while it is out of view, such as one being dragged. */
  keepKey?: string | null;
}): VirtualGrid => {
  const [list, setList] = useState<HTMLElement | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const placement = usePlacement(list);
  const columns = placement?.columns ?? 1;
  const gap = placement?.gap ?? 0;
  const offset = placement?.offset ?? 0;
  const rowCount = rowCountOf(count, columns);

  const keptRows = useMemo(() => {
    const rows: number[] = [];
    if (focusedKey !== null || keepKey !== null) {
      for (let index = 0; index < count; index += 1) {
        const key = getKey(index);
        if (key === focusedKey || key === keepKey) {
          rows.push(Math.floor(index / columns));
        }
      }
    }
    return rows;
  }, [columns, count, focusedKey, getKey, keepKey]);

  // oxlint-disable-next-line react/incompatible-library -- the web app and extension don't use React Compiler
  const virtualizer = useVirtualizer<HTMLElement, HTMLElement>({
    count: rowCount,
    estimateSize: () => estimateRowHeight,
    gap,
    getItemKey: useCallback(
      (row: number) => `${columns}:${getKey(row * columns)}`,
      [columns, getKey]
    ),
    getScrollElement: () => placement?.scroller ?? null,
    overscan: OVERSCAN_ROWS,
    rangeExtractor: useCallback(
      (range: Parameters<typeof defaultRangeExtractor>[0]) =>
        mergeIndexes(defaultRangeExtractor(range), keptRows, range.count),
      [keptRows]
    ),
    scrollMargin: offset,
    useFlushSync: false,
  });

  const rows = virtualizer.getVirtualItems().map((row) => ({
    end: row.end - offset,
    index: row.index,
    start: row.start - offset,
  }));

  return {
    entries: gridEntries(rows, {
      columns,
      count,
      gap,
      total: virtualizer.getTotalSize(),
    }),
    itemProps: (index) =>
      // A grid stretches its items, so the first one is as high as the row.
      index % columns === 0
        ? {
            "data-index": index / columns,
            "data-item-index": index,
            ref: virtualizer.measureElement,
          }
        : { "data-item-index": index },
    listProps: {
      onBlur: () => {
        setFocusedKey(null);
      },
      onFocus: (event) => {
        const item = event.target.closest<HTMLElement>("[data-item-index]");
        const index = Number(item?.dataset.itemIndex ?? -1);
        setFocusedKey(index >= 0 && index < count ? getKey(index) : null);
      },
      ref: setList,
      style: LIST_STYLE,
    },
  };
};
