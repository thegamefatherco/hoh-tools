import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Label } from "@hoh-tools/ui/components/label";
import { BellRing } from "lucide-react";
import { useId, useState } from "react";

import { useStorageItem } from "@/hooks/use-storage-item";
import { ALERT_KINDS } from "@/lib/alerts/settings";
import type { AlertRule } from "@/lib/alerts/settings";
import type { SoundLibrary } from "@/lib/alerts/sound-library";
import {
  alertSettingsItem,
  alertSoundsItem,
  queueTimersItem,
} from "@/lib/alerts/storage";
import { createQueuedUpdater } from "@/lib/queued-update";

import { RunningQueues } from "./alerts/running-queues";
import { SoundList } from "./alerts/sound-list";
import { SoundMenu } from "./alerts/sound-menu";
import { VolumeSlider } from "./alerts/volume-slider";

const LABELS: Readonly<Record<TimerKind, string>> = {
  building: "Constructions and upgrades",
  expansion: "Expansions",
  production: "Productions",
};

const updateSettings = createQueuedUpdater(
  alertSettingsItem,
  "the alert settings",
  "hoh-tools:alert-settings"
);

const changeRule = async (
  kind: TimerKind,
  change: Partial<AlertRule>
): Promise<void> => {
  await updateSettings((current) => ({
    ...current,
    rules: {
      ...current.rules,
      [kind]: { ...current.rules[kind], ...change },
    },
  }));
};

const AlertRow = ({
  kind,
  rule,
  sounds,
}: {
  kind: TimerKind;
  rule: AlertRule;
  sounds: SoundLibrary;
}) => {
  const checkboxId = useId();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <li className="flex flex-col gap-1 border p-2">
      <div className="flex items-center gap-2">
        <Checkbox
          checked={rule.isOn}
          id={checkboxId}
          onCheckedChange={(isOn) => {
            void changeRule(kind, { isOn });
          }}
        />
        <Label className="flex-1" htmlFor={checkboxId}>
          {LABELS[kind]}
        </Label>
        <SoundMenu
          description={LABELS[kind]}
          onChange={(soundId) => {
            void changeRule(kind, { soundId });
          }}
          onProblem={setProblem}
          soundId={rule.soundId}
          sounds={sounds}
        />
      </div>
      {problem === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {problem}
        </p>
      )}
    </li>
  );
};

/** The operating system can hide notifications without telling the extension. */
const TestButton = () => {
  const [message, setMessage] = useState<string | null>(null);
  const send = async (): Promise<void> => {
    try {
      await browser.notifications.create({
        iconUrl: browser.runtime.getURL("/icon/128.png"),
        message: "Alerts from HoH Tools look like this.",
        title: "Test notification",
        type: "basic",
      });
      setMessage(
        "Sent. If you don't see it, allow notifications from your browser in your system settings."
      );
    } catch (error) {
      console.error("[hoh-tools] Could not show a notification", error);
      setMessage("The browser could not show it.");
    }
  };
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        onClick={() => {
          void send();
        }}
        size="sm"
        variant="outline"
      >
        <BellRing aria-hidden data-icon="inline-start" />
        Send a test notification
      </Button>
      <p aria-live="polite" className="text-muted-foreground text-xs">
        {message}
      </p>
    </div>
  );
};

/** Notifications for the queues of the player's cities, the same on every world. */
export const AlertsTool = () => {
  const pauseId = useId();
  const settings = useStorageItem(alertSettingsItem);
  const sounds = useStorageItem(alertSoundsItem);
  const servers = useStorageItem(queueTimersItem);
  // Nothing to show yet: the defaults would flash before the player's choices.
  if (settings === undefined || sounds === undefined || servers === undefined) {
    return null;
  }
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
      <header className="grid gap-1">
        <h1 className="text-lg font-semibold">Alerts</h1>
        <p className="text-muted-foreground text-xs">
          Get a notification when something finishes in your cities, on any
          world. The game can be closed; the browser has to be running.
        </p>
      </header>
      <ul className="flex flex-col gap-2">
        {ALERT_KINDS.map((kind) => (
          <AlertRow
            key={kind}
            kind={kind}
            rule={settings.rules[kind]}
            sounds={sounds}
          />
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <Checkbox
          checked={settings.isPaused}
          id={pauseId}
          onCheckedChange={(isPaused) => {
            void updateSettings((current) => ({ ...current, isPaused }));
          }}
        />
        <Label htmlFor={pauseId}>Pause all alerts</Label>
      </div>
      <VolumeSlider
        onChange={async (volume) =>
          await updateSettings((current) => ({ ...current, volume }))
        }
        volume={settings.volume}
      />
      <SoundList sounds={sounds} />
      <RunningQueues servers={servers} />
      <TestButton />
    </div>
  );
};
