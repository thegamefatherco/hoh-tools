"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { ComboboxListArea } from "@hoh-tools/ui/components/combobox";
import {
  activeLabelRow,
  mergeIndexes,
  optionRowsOf,
} from "@hoh-tools/ui/lib/virtual-rows";
import type { OptionGroup } from "@hoh-tools/ui/lib/virtual-rows";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

const LABEL_HEIGHT = 32;
const NONE = -1;

interface Highlight {
  /** Option index, or -1. */
  index: number;
  /** Scroll to it: the pointer is already on what it highlights. */
  isScrolledTo: boolean;
}

const NO_HIGHLIGHT: Highlight = { index: NONE, isScrolledTo: false };

const HighlightContext = createContext<Highlight>(NO_HIGHLIGHT);

/** A single-choice combobox for long lists; pair it with `VirtualComboboxList`. */
export const VirtualCombobox = <Value,>(
  props: Omit<
    ComboboxPrimitive.Root.Props<Value>,
    "multiple" | "onItemHighlighted" | "virtualized"
  >
) => {
  const [highlight, setHighlight] = useState(NO_HIGHLIGHT);
  return (
    <HighlightContext.Provider value={highlight}>
      <ComboboxPrimitive.Root<Value>
        {...props}
        onItemHighlighted={(_value, { index, reason }) => {
          setHighlight({ index, isScrolledTo: reason !== "pointer" });
        }}
        virtualized
      />
    </HighlightContext.Provider>
  );
};

/** What each option passes on to its `ComboboxItem`. */
export interface VirtualOptionProps {
  "aria-posinset": number;
  "aria-setsize": number;
  index: number;
}

/** The options of a `VirtualCombobox`, flat or grouped; only the ones in view are rendered. */
export const VirtualComboboxList = <Item,>({
  estimateItemHeight,
  getKey,
  renderItem,
}: {
  /** Used for the options not measured yet. */
  estimateItemHeight: number;
  /** Define it outside the component, or memoize it. */
  getKey: (item: Item) => string;
  renderItem: (item: Item, optionProps: VirtualOptionProps) => ReactNode;
}) => {
  const filtered = ComboboxPrimitive.useFilteredItems<
    Item | OptionGroup<Item>
  >();
  const { labelRows, optionRows, rows } = useMemo(
    () => optionRowsOf(filtered),
    [filtered]
  );
  const highlight = useContext(HighlightContext);
  const highlightedRow = optionRows[highlight.index] ?? NONE;
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  /** The pinned group label; set while the virtualizer works out what to render. */
  const pinnedRow = useRef<number | null>(null);

  // oxlint-disable-next-line react/incompatible-library -- the web app and extension don't use React Compiler
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: rows.length,
    estimateSize: (row) =>
      rows[row]?.kind === "label" ? LABEL_HEIGHT : estimateItemHeight,
    getItemKey: useCallback(
      (index: number) => {
        const row = rows[index];
        if (row === undefined) {
          return index;
        }
        return row.kind === "label"
          ? `label:${row.label}`
          : `option:${getKey(row.item)}`;
      },
      [getKey, rows]
    ),
    getScrollElement: () => viewport,
    overscan: 6,
    rangeExtractor: useCallback(
      (range: Parameters<typeof defaultRangeExtractor>[0]) => {
        pinnedRow.current = activeLabelRow(labelRows, range.startIndex);
        return mergeIndexes(
          defaultRangeExtractor(range),
          // The highlighted option stays rendered, for the input's aria-activedescendant.
          [pinnedRow.current ?? NONE, highlightedRow],
          range.count
        );
      },
      [highlightedRow, labelRows]
    ),
    // Keeps a highlighted option from hiding under the pinned label.
    scrollPaddingStart: labelRows.length > 0 ? LABEL_HEIGHT : 0,
    useFlushSync: false,
  });

  useLayoutEffect(() => {
    if (viewport !== null && highlight.isScrolledTo && highlightedRow >= 0) {
      virtualizer.scrollToIndex(highlightedRow, { align: "auto" });
    }
  }, [highlight, highlightedRow, viewport, virtualizer]);

  return (
    <ComboboxListArea viewportRef={setViewport}>
      <ComboboxPrimitive.List
        className="relative outline-none"
        data-slot="combobox-list"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map(({ index, key, start }) => {
          const row = rows[index];
          if (row === undefined) {
            return null;
          }
          const isPinned = index === pinnedRow.current;
          return (
            <div
              className={isPinned ? "sticky top-0 z-10" : "absolute inset-x-0"}
              data-index={index}
              key={key}
              ref={virtualizer.measureElement}
              role="presentation"
              style={isPinned ? undefined : { top: start }}
            >
              {row.kind === "label" ? (
                <div className="bg-popover text-muted-foreground px-2 py-2 text-xs font-medium">
                  {row.label}
                </div>
              ) : (
                renderItem(row.item, {
                  "aria-posinset": row.index + 1,
                  "aria-setsize": optionRows.length,
                  index: row.index,
                })
              )}
            </div>
          );
        })}
      </ComboboxPrimitive.List>
    </ComboboxListArea>
  );
};
