import { useCallback, useState } from "react";

/** The height of an element as it changes; 0 while it isn't rendered. Pass `ref` to the element. */
export const useHeight = (): {
  height: number;
  ref: (element: HTMLElement | null) => (() => void) | undefined;
} => {
  const [height, setHeight] = useState(0);
  const ref = useCallback((element: HTMLElement | null) => {
    if (element === null) {
      return;
    }
    // It also reports once when it starts.
    const observer = new ResizeObserver(() => {
      setHeight(element.offsetHeight);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      setHeight(0);
    };
  }, []);
  return { height, ref };
};
