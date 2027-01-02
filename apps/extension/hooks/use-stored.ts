import { useCallback, useEffect, useRef, useState } from "react";

import { followSource } from "@/lib/loadable";
import type { Loadable, StoredSource } from "@/lib/loadable";

const LOADING = { status: "loading" } as const;

/** A loadable and how to read it again after a failure. */
export type Stored<T> = Loadable<T> & { handleRetry: () => void };

/** A stored value, kept in step with storage. Define `source` outside the component. */
export const useStored = <T>(source: StoredSource<T>): Stored<T> => {
  const [state, setState] = useState<Loadable<T>>(LOADING);
  const stop = useRef<(() => void) | null>(null);

  const follow = useCallback((): void => {
    stop.current?.();
    stop.current = followSource(source, setState);
  }, [source]);

  useEffect(() => {
    follow();
    return () => {
      stop.current?.();
      stop.current = null;
    };
  }, [follow]);

  const handleRetry = useCallback((): void => {
    setState(LOADING);
    follow();
  }, [follow]);

  return { ...state, handleRetry };
};
