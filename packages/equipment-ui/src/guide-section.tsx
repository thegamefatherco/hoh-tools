import { GUIDE_LIMITS } from "@hoh-tools/equipment/guides";
import { Input } from "@hoh-tools/ui/components/input";
import type { ReactNode } from "react";

/** One part of a build: its title, a short status or total, and its actions on the right. */
export const GuideSection = ({
  actions,
  children,
  meta,
  title,
}: {
  actions?: ReactNode;
  children: ReactNode;
  meta?: ReactNode;
  title: string;
}) => (
  <section aria-label={title} className="flex min-w-0 flex-col gap-2">
    <header className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
      <h3 className="text-sm font-medium">{title}</h3>
      {meta}
      {actions !== undefined && (
        <span className="ml-auto flex items-center gap-1">{actions}</span>
      )}
    </header>
    {children}
  </section>
);

/** The optional comment of a relic, matchup or loadout. */
export const CommentInput = ({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (comment: string) => void;
  value: string;
}) => (
  <Input
    aria-label={label}
    maxLength={GUIDE_LIMITS.comment}
    onChange={(event) => {
      onChange(event.target.value);
    }}
    placeholder="Comment (optional)"
    value={value}
  />
);
