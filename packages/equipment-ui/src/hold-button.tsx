import { Button } from "@hoh-tools/ui/components/button";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { KeyboardEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

/** How long the button is held before it acts. */
const HOLD_MS = 1500;
const HOLD_KEYS: ReadonlySet<string> = new Set([" ", "Enter"]);

/** A destructive button that acts only after being held down, by pointer, Space or Enter. */
export const HoldButton = ({
  children,
  disabled = false,
  onHold,
}: {
  children: ReactNode;
  disabled?: boolean;
  onHold: () => void;
}) => {
  const [isHolding, setIsHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const release = (): void => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    setIsHolding(false);
  };

  const press = (): void => {
    release();
    setIsHolding(true);
    timer.current = setTimeout(() => {
      release();
      onHold();
    }, HOLD_MS);
  };

  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    []
  );

  const onKeyDown = (event: KeyboardEvent): void => {
    // A repeat is a key still down from elsewhere, such as from opening the dialog.
    if (HOLD_KEYS.has(event.key) && !event.repeat) {
      press();
    }
  };

  return (
    <Button
      className="relative touch-none overflow-hidden"
      disabled={disabled}
      onBlur={release}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onKeyDown={onKeyDown}
      onKeyUp={release}
      onPointerCancel={release}
      onPointerDown={(event) => {
        if (event.button === 0) {
          press();
        }
      }}
      onPointerLeave={release}
      onPointerUp={release}
      variant="destructive"
    >
      <span
        aria-hidden
        className={cn(
          "bg-destructive/30 absolute inset-y-0 left-0 ease-linear",
          isHolding ? "w-full transition-[width]" : "w-0"
        )}
        style={{ transitionDuration: isHolding ? `${HOLD_MS}ms` : "0ms" }}
      />
      <span className="relative inline-flex items-center gap-1.5">
        {children}
      </span>
    </Button>
  );
};
