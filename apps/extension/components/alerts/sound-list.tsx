import { ConfirmButton } from "@hoh-tools/equipment-ui/confirm-button";
import { Button } from "@hoh-tools/ui/components/button";
import { Play } from "lucide-react";
import { useId } from "react";

import { alertsWithSound } from "@/lib/alerts/settings";
import type { AlertSettings } from "@/lib/alerts/settings";
import { deleteSound, previewSound } from "@/lib/alerts/sound-library";
import type { SoundLibrary } from "@/lib/alerts/sound-library";

import { reportSave } from "../report-save";

/** "Used by 3 alerts": they go back to the browser's sound when it is deleted. */
const usageOf = (count: number): string => {
  if (count === 0) {
    return "Not used";
  }
  return `Used by ${count} ${count === 1 ? "alert" : "alerts"}`;
};

/** The sounds the player added, for all worlds. */
export const SoundList = ({
  settings,
  sounds,
}: {
  settings: AlertSettings;
  sounds: SoundLibrary;
}) => {
  const headingId = useId();
  const entries = Object.entries(sounds);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold" id={headingId}>
        Your sounds
      </h2>
      <p className="text-muted-foreground text-xs">
        {entries.length === 0
          ? "None yet. Open an alert under Alerts, press its sound and pick “Add a sound…”."
          : "Shared by all worlds. Alerts whose sound you delete use the browser default."}
      </p>
      {entries.length > 0 && (
        <ul aria-labelledby={headingId} className="flex flex-col gap-2">
          {entries.map(([id, sound]) => (
            <li className="flex items-center gap-1 border p-2 text-xs" key={id}>
              <span className="grid min-w-0 flex-1">
                <span className="truncate" title={sound.name}>
                  {sound.name}
                </span>
                <span className="text-muted-foreground">
                  {usageOf(alertsWithSound(settings, id))}
                </span>
              </span>
              <Button
                aria-label={`Play: ${sound.name}`}
                onClick={() => {
                  void previewSound(sound);
                }}
                size="icon-sm"
                title="Play"
                variant="ghost"
              >
                <Play aria-hidden />
              </Button>
              <ConfirmButton
                label={`Delete: ${sound.name}`}
                onConfirm={() => {
                  void reportSave(
                    deleteSound(id),
                    "Could not delete the sound."
                  );
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
