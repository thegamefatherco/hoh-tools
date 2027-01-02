import { LoadError, LoadingState } from "@hoh-tools/ui/components/load-state";

import type { Loadable } from "@/lib/loadable";

/** Stands in for a tool until what it shows has been read, or says that it can't be. */
export const NotReady = ({
  onRetry,
  state,
  title,
}: {
  onRetry: () => void;
  state: Loadable<unknown>;
  /** What could not be read: "Could not read your equipment". */
  title: string;
}) =>
  state.status === "failed" ? (
    <div className="mx-auto w-full max-w-2xl p-4">
      <LoadError onRetry={onRetry} title={title} />
    </div>
  ) : (
    <LoadingState />
  );
