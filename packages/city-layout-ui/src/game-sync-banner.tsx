import type { CapturedGameCity } from "@hoh-tools/city-layout/game-import";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { Download } from "lucide-react";

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

/** "just now", "3 minutes ago", "2 hours ago", "yesterday". */
export const capturedAgo = (capturedAt: number, now = Date.now()): string => {
  const minutes = Math.round((now - capturedAt) / MS_PER_MINUTE);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < MINUTES_PER_HOUR) {
    return relative.format(-minutes, "minute");
  }
  const hours = Math.round(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) {
    return relative.format(-hours, "hour");
  }
  return relative.format(-Math.round(hours / HOURS_PER_DAY), "day");
};

/** Offers the city read from the game when the player's own changes kept it from updating. */
export const GameSyncBanner = ({
  capture,
  running,
  onDismiss,
  onImport,
}: {
  capture: CapturedGameCity;
  /** A search is running: importing would stop it, so the player is told. */
  running: boolean;
  onDismiss: () => void;
  onImport: () => void;
}) => (
  <Alert role="status">
    <Download aria-hidden />
    <AlertTitle>Your city from the game</AlertTitle>
    <AlertDescription className="grid gap-2">
      <p>
        Read {capturedAgo(capture.capturedAt)}. You have changes here, so this
        city wasn't updated. Importing replaces its buildings, expansions and
        map; your objective weights and culture values stay.
        {running ? " It also stops the running search." : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onImport} size="sm">
          Import from game
        </Button>
        <Button onClick={onDismiss} size="sm" variant="ghost">
          Dismiss
        </Button>
      </div>
    </AlertDescription>
  </Alert>
);
