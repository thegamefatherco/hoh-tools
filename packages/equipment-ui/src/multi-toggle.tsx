import { Toggle } from "@hoh-tools/ui/components/toggle";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { ReactNode } from "react";

import { toggle } from "./filters.ts";

export interface MultiToggleOption<T> {
  /** Shown before the label, or alone when `iconOnly`. */
  icon?: ReactNode;
  label: string;
  /** Extra classes for this option's text (e.g. a rarity colour). */
  labelClassName?: string;
  value: T;
}

/**
 * A row of toggle buttons where any number can be on; none on means "any". Icon-only options
 * keep their name as the accessible label and tooltip.
 */
export const MultiToggle = <T extends number | string>({
  className,
  iconOnly = false,
  label,
  onChange,
  options,
  value,
}: {
  className?: string;
  iconOnly?: boolean;
  label: string;
  onChange: (value: T[]) => void;
  options: readonly MultiToggleOption<T>[];
  value: readonly T[];
}) => (
  <div
    aria-label={label}
    className={cn("flex flex-wrap gap-0.5", className)}
    role="group"
  >
    {options.map((option) => (
      <Toggle
        aria-label={iconOnly ? option.label : undefined}
        className="data-pressed:border-primary data-pressed:bg-primary/15"
        key={option.value}
        onPressedChange={() => {
          onChange(toggle(value, option.value));
        }}
        pressed={value.includes(option.value)}
        size="sm"
        title={option.label}
        variant="outline"
      >
        {option.icon}
        {!iconOnly && (
          <span className={option.labelClassName}>{option.label}</span>
        )}
      </Toggle>
    ))}
  </div>
);
