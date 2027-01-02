import type { ReactNode } from "react";

/**
 * The top of a tool: what it is, how current its data is, and what can be done with all of it. In
 * the side panel the tool menu right above already shows the title, so only screen readers get it.
 */
export const PageHeader = ({
  actions,
  children,
  description,
  title,
}: {
  actions?: ReactNode;
  /** The status line: counts, when the data was read, which server. */
  children?: ReactNode;
  description?: string;
  title: string;
}) => (
  <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
    <div className="flex min-w-0 flex-col gap-1">
      <h1 className="text-xl font-semibold in-data-[shell=panel]:sr-only">
        {title}
      </h1>
      {description !== undefined && (
        <p className="text-muted-foreground text-xs/relaxed">{description}</p>
      )}
      {children !== undefined && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {children}
        </div>
      )}
    </div>
    {actions !== undefined && (
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    )}
  </header>
);
