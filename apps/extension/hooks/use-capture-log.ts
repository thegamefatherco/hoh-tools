import { useCallback, useEffect, useState } from "react";

import {
  asCaptureLog,
  CAPTURE_LOG_ENABLED_KEY,
  CAPTURE_LOG_KEY,
} from "@/lib/capture-log";
import type { CaptureLogEntry, CaptureLogFile } from "@/lib/capture-log";

export interface CaptureLog {
  clear: () => Promise<void>;
  entries: CaptureLogEntry[];
  exportFile: () => void;
  isRecording: boolean;
  setRecording: (isRecording: boolean) => Promise<void>;
}

const download = (file: CaptureLogFile): void => {
  const blob = new Blob([JSON.stringify(file)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `hoh-capture-${file.exportedAt.replaceAll(":", "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
};

/** The recorded game calls and the recording switch, kept in step with storage. */
export const useCaptureLog = (): CaptureLog => {
  const [entries, setEntries] = useState<CaptureLogEntry[]>([]);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    let isActive = true;
    const load = async (): Promise<void> => {
      try {
        const [log, enabled] = await Promise.all([
          storage.getItem(CAPTURE_LOG_KEY),
          storage.getItem(CAPTURE_LOG_ENABLED_KEY),
        ]);
        if (isActive) {
          setEntries(asCaptureLog(log));
          setIsRecording(enabled === true);
        }
      } catch {
        // Storage is unavailable: nothing to show.
      }
    };
    void load();
    const unwatchLog = storage.watch(CAPTURE_LOG_KEY, (value) => {
      setEntries(asCaptureLog(value));
    });
    const unwatchEnabled = storage.watch(CAPTURE_LOG_ENABLED_KEY, (value) => {
      setIsRecording(value === true);
    });
    return () => {
      isActive = false;
      unwatchLog();
      unwatchEnabled();
    };
  }, []);

  const setRecording = useCallback(async (next: boolean): Promise<void> => {
    await storage.setItem(CAPTURE_LOG_ENABLED_KEY, next);
  }, []);

  const clear = useCallback(async (): Promise<void> => {
    await storage.removeItem(CAPTURE_LOG_KEY);
  }, []);

  const exportFile = useCallback((): void => {
    download({ entries, exportedAt: new Date().toISOString(), version: 1 });
  }, [entries]);

  return { clear, entries, exportFile, isRecording, setRecording };
};
