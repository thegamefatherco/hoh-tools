import {
  cityById,
  displayName,
  buildingById,
} from "@hoh-tools/city-layout/data";
import type { RawCity } from "@hoh-tools/city-layout/data";
import { reconcileLayout } from "@hoh-tools/city-layout/edit";
import { buildInput, toStoredResult } from "@hoh-tools/city-layout/input";
import type { EngineInput, Layout } from "@hoh-tools/city-layout/input";
import { reportLayout } from "@hoh-tools/city-layout/scoring";
import type { LayoutReport } from "@hoh-tools/city-layout/scoring";
import {
  citySetupOf,
  defaultState,
  parseStateText,
  serializeState,
} from "@hoh-tools/city-layout/setup";
import type {
  CitySetup,
  SavedState,
  StoredResult,
} from "@hoh-tools/city-layout/setup";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { Dispatch } from "react";

import { intensityLabel, profileFor } from "./intensity";
import { startOptimizer } from "./optimizer-client";
import type {
  OptimizerRun,
  OptimizerWorker,
  RunConfig,
  RunSummary,
} from "./optimizer-client";
import { reduce, withoutSyncMarks } from "./state";
import type { Action } from "./state";

const STORAGE_KEY = "hoh-tools.city-layout.setup";
const NOTICE_MS = 3500;
const MS_PER_SECOND = 1000;

/** Reads the remembered setup. Storage may be unavailable; everything works without it. */
const loadState = (): SavedState => {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text !== null) {
      const parsed = parseStateText(text);
      if (parsed.ok) {
        return parsed.state;
      }
    }
  } catch {
    // Storage is unavailable: start from the defaults.
  }
  return defaultState();
};

const saveState = (state: SavedState): void => {
  try {
    localStorage.setItem(STORAGE_KEY, serializeState(state));
  } catch {
    // Storage is unavailable or full: the setup is simply not remembered.
  }
};

/**
 * What the map shows. A stored result is fitted to the current buildings and expansions
 * (`reconcileLayout`): whatever no longer fits waits in the inventory, unplaced.
 */
export type Evaluation =
  | { kind: "empty" }
  | { kind: "ready"; layout: Layout; report: LayoutReport };

export interface RunState {
  fraction: number;
  /** Status text under the progress bar. */
  message: string;
  running: boolean;
  /** How the search uses the machine, e.g. "2 workers · Balanced". */
  where: string;
}

const IDLE: RunState = { fraction: 0, message: "", running: false, where: "" };

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** "2 workers · Balanced", or "GPU · 2048 chains · Balanced". */
export const describeRun = (
  config: RunConfig,
  backend: RunConfig["backend"],
  level: string
): string => {
  if (backend === "gpu") {
    return `GPU · ${plural(config.chains, "chain")} · ${level}`;
  }
  return `${plural(config.workers, "worker")} · ${level}`;
};

const summaryMessage = (summary: RunSummary, where: string): string => {
  const seconds = Math.round(summary.elapsedMs / MS_PER_SECOND);
  const verb = summary.stopped ? "Stopped" : "Done";
  const fallback = summary.fallbackReason
    ? ` · GPU unavailable (${summary.fallbackReason}), ran on the CPU`
    : "";
  const failure = summary.error ? ` · ${summary.error}` : "";
  return `${verb} after ${seconds} s · ${where}${fallback}${failure}`;
};

export interface CityLayout {
  city: RawCity;
  dispatch: Dispatch<Action>;
  /** Edit mode: buildings are dragged by hand and can wait in the inventory. */
  editing: boolean;
  evaluation: Evaluation;
  input: EngineInput;
  /** A live preview is shown instead of the stored result. */
  isPreview: boolean;
  /** Replaces the whole setup (Save / load); returns an error message or null. */
  load: (text: string) => string | null;
  notice: string | null;
  run: RunState;
  /** Turns edit mode on or off; it stays off while a search runs. */
  setEditing: (editing: boolean) => void;
  setup: CitySetup;
  /** Shows a short notice to the player. */
  showNotice: (message: string) => void;
  start: (warm: boolean) => void;
  state: SavedState;
  stop: () => void;
  /** Shows another city; a running search stops and keeps its best layout in its own city. */
  switchCity: (cityId: string) => void;
  /** Dispatches an action that changes the city or replaces the setup: cancels a running search. */
  dispatchCancelling: Dispatch<Action>;
}

/** State for the city layout optimizer. Client-only: it reads storage and starts workers. */
export const useCityLayout = (
  createWorker: () => OptimizerWorker
): CityLayout => {
  const [state, dispatch] = useReducer(reduce, undefined, loadState);
  const [run, setRun] = useState<RunState>(IDLE);
  const [preview, setPreview] = useState<StoredResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const runRef = useRef<OptimizerRun | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const cancel = useCallback((): void => {
    runRef.current?.cancel();
    runRef.current = null;
    setRun(IDLE);
    setPreview(null);
  }, []);

  // Another page of the extension (side panel or tab) saved a change: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (
        event.key !== STORAGE_KEY ||
        event.newValue === null ||
        runRef.current
      ) {
        return;
      }
      const parsed = parseStateText(event.newValue);
      if (parsed.ok) {
        dispatch({ state: parsed.state, type: "replace" });
      }
    };
    addEventListener("storage", onStorage);
    return () => {
      removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(
    () => () => {
      runRef.current?.cancel();
      if (noticeTimer.current) {
        clearTimeout(noticeTimer.current);
      }
    },
    []
  );

  const showNotice = useCallback((message: string): void => {
    setNotice(message);
    if (noticeTimer.current) {
      clearTimeout(noticeTimer.current);
    }
    noticeTimer.current = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
  }, []);

  const dispatchCancelling = useCallback(
    (action: Action): void => {
      cancel();
      dispatch(action);
    },
    [cancel]
  );

  const city = cityById(state.city) ?? cityById(defaultState().city);
  if (city === undefined) {
    throw new Error("The game data has no Capital");
  }
  const setup = citySetupOf(state, city.id);
  const input = useMemo(
    () => buildInput(city.id, setup, state.opts),
    [city.id, setup, state.opts]
  );

  const shown = preview ?? setup.result;
  const evaluation = useMemo((): Evaluation => {
    if (shown === null && !editing) {
      return { kind: "empty" };
    }
    const layout = reconcileLayout(input, shown);
    return { kind: "ready", layout, report: reportLayout(input, layout) };
  }, [editing, input, shown]);

  const changeEditing = useCallback((next: boolean): void => {
    if (next && runRef.current) {
      return;
    }
    setEditing(next);
  }, []);

  const start = (warm: boolean): void => {
    if (runRef.current) {
      return;
    }
    if (input.items.length === 0) {
      showNotice("Add some buildings first.");
      return;
    }
    setEditing(false);
    const runInput: EngineInput = { ...input };
    // Continue: pins stay, placed buildings are the starting point, and the search
    // places the buildings waiting in the inventory.
    if (warm && evaluation.kind === "ready") {
      runInput.init = evaluation.layout;
    }
    const { backend, intensity } = state.opts;
    const profile = profileFor(intensity, navigator.hardwareConcurrency);
    const config: RunConfig = {
      backend,
      chains: profile.chains,
      duty: profile.duty,
      // The GPU runs its chains in parallel; one worker drives it.
      workers: backend === "gpu" ? 1 : profile.workers,
    };
    const level = intensityLabel(intensity);
    const cityId = city.id;
    let where = describeRun(config, backend, level);
    setRun({ fraction: 0, message: "", running: true, where });
    runRef.current = startOptimizer(createWorker, runInput, config, {
      onBackend: (actual) => {
        where = describeRun(config, actual, level);
        setRun((current) =>
          current.running ? { ...current, where } : current
        );
      },
      onDone: (summary) => {
        runRef.current = null;
        setPreview(null);
        if (summary.layout) {
          dispatch({
            city: cityId,
            result: toStoredResult(summary.layout, runInput),
            type: "result",
          });
        }
        setRun({
          fraction: 1,
          message: summaryMessage(
            summary,
            describeRun(config, summary.backend, level)
          ),
          running: false,
          where: "",
        });
      },
      onPreview: (layout) => {
        setPreview(toStoredResult(layout, runInput));
      },
      onProgress: (fraction) => {
        setRun((current) =>
          current.running ? { ...current, fraction } : current
        );
      },
    });
  };

  const stop = (): void => {
    runRef.current?.stop();
  };

  const switchCity = (cityId: string): void => {
    // Saves the best layout right away (`onDone`), before the city changes.
    runRef.current?.stop();
    cancel();
    setEditing(false);
    // It was about the other city.
    setNotice(null);
    dispatch({ city: cityId, type: "city" });
  };

  const load = (text: string): string | null => {
    const parsed = parseStateText(text);
    if (!parsed.ok) {
      return parsed.error;
    }
    dispatchCancelling({
      state: withoutSyncMarks(parsed.state),
      type: "replace",
    });
    return null;
  };

  return {
    city,
    dispatch,
    dispatchCancelling,
    editing,
    evaluation,
    input,
    isPreview: preview !== null,
    load,
    notice,
    run,
    setEditing: changeEditing,
    setup,
    showNotice,
    start,
    state,
    stop,
    switchCity,
  };
};

/** Display name for a stripped building id. */
export const nameOf = (id: string): string => {
  const building = buildingById(id);
  return building ? displayName(building) : id;
};
