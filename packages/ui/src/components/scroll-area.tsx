"use client";

import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import { cn } from "cn";
import type * as React from "react";

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "z-20 flex touch-none p-px transition-colors select-none data-horizontal:h-2.5 data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent data-vertical:h-full data-vertical:w-2.5 data-vertical:border-l data-vertical:border-l-transparent",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="bg-border relative flex-1 rounded-none"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

function ScrollArea({
  className,
  children,
  contentClassName,
  orientation = "vertical",
  viewportClassName,
  viewportProps,
  viewportRef,
  ...props
}: ScrollAreaPrimitive.Root.Props & {
  contentClassName?: string;
  orientation?: "both" | "horizontal" | "vertical";
  viewportClassName?: string;
  viewportProps?: Omit<ScrollAreaPrimitive.Viewport.Props, "className"> &
    Record<`data-${string}`, string>;
  /** The scrolling element itself; `ref` is the frame around it. */
  viewportRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative flex min-h-0 min-w-0 flex-col", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        {...viewportProps}
        ref={viewportRef}
        // Positioned, so that hidden inputs and labels inside scroll with it instead of overflowing the page.
        className={cn(
          "focus-visible:ring-ring/50 relative min-h-0 w-full flex-auto rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:outline-1 focus-visible:ring-inset",
          viewportClassName
        )}
      >
        {/* Watched for size changes, so the thumb follows content that grows. */}
        <ScrollAreaPrimitive.Content
          data-slot="scroll-area-content"
          className={contentClassName}
          // Fitting the content's width would keep long text from truncating.
          style={orientation === "vertical" ? { minWidth: 0 } : undefined}
        >
          {children}
        </ScrollAreaPrimitive.Content>
      </ScrollAreaPrimitive.Viewport>
      {orientation === "horizontal" ? null : <ScrollBar />}
      {orientation === "vertical" ? null : (
        <ScrollBar orientation="horizontal" />
      )}
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

/**
 * Scrolls sideways only, so what sticks to the scroll area around it still does. Its scrollbar stays
 * in view at the bottom of that one. Firefox and Safari may still take it for a scroll area of its
 * own: turn `isEnabled` off while the content fits.
 */
function SidewaysScrollArea({
  children,
  isEnabled,
  startInset = 0,
}: {
  children: React.ReactNode;
  isEnabled: boolean;
  /** Width of what sticks at the start, so that focused controls scroll clear of it. */
  startInset?: number;
}) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="sideways-scroll-area"
      className="relative flex min-w-0 flex-col"
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="sideways-scroll-area-viewport"
        // Positioned, so that hidden labels inside scroll with it instead of overflowing the page.
        className="focus-visible:ring-ring/50 relative w-full outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
        style={{
          overflow: isEnabled ? "auto clip" : "visible",
          scrollPaddingInlineStart: startInset,
        }}
      >
        <ScrollAreaPrimitive.Content style={{ minWidth: 0 }}>
          {children}
        </ScrollAreaPrimitive.Content>
      </ScrollAreaPrimitive.Viewport>
      {isEnabled && (
        <ScrollBar
          orientation="horizontal"
          style={{ bottom: 0, position: "sticky" }}
        />
      )}
    </ScrollAreaPrimitive.Root>
  );
}

export { ScrollArea, ScrollBar, SidewaysScrollArea };
