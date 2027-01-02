import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Input } from "@hoh-tools/ui/components/input";
import { Label } from "@hoh-tools/ui/components/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { Switch } from "@hoh-tools/ui/components/switch";
import { useId } from "react";

import type { QuietHours } from "@/lib/alerts/quiet-hours";
import { SNOOZE_MINUTES } from "@/lib/alerts/settings";
import type { AlertSettings } from "@/lib/alerts/settings";

import { updateSettings } from "./change-settings";
import { VolumeSlider } from "./volume-slider";

const changeQuietHours = async (change: Partial<QuietHours>): Promise<void> => {
  await updateSettings((current) => ({
    ...current,
    quietHours: { ...current.quietHours, ...change },
  }));
};

const TimeInput = ({
  isDisabled,
  label,
  onChange,
  value,
}: {
  isDisabled: boolean;
  label: string;
  onChange: (time: string) => void;
  value: string;
}) => (
  <Input
    aria-label={label}
    className="h-7 w-24 tabular-nums"
    disabled={isDisabled}
    onChange={({ target }) => {
      // Empty while a part of the time is missing.
      if (target.value !== "") {
        onChange(target.value);
      }
    }}
    type="time"
    value={value}
  />
);

/** When and how notifications come, for every alert. */
export const DeliverySettings = ({
  settings: { quietHours, snoozeMinutes, volume },
}: {
  settings: AlertSettings;
}) => {
  const headingId = useId();
  const quietId = useId();
  const snoozeId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="text-xs font-medium" id={headingId}>
        Notifications
      </h2>
      <div className="flex flex-col gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Switch
            checked={quietHours.isOn}
            id={quietId}
            onCheckedChange={(isOn) => {
              void changeQuietHours({ isOn });
            }}
          />
          <Label htmlFor={quietId}>Quiet hours</Label>
          <TimeInput
            isDisabled={!quietHours.isOn}
            label="Quiet from"
            onChange={(from) => {
              void changeQuietHours({ from });
            }}
            value={quietHours.from}
          />
          <span aria-hidden>to</span>
          <TimeInput
            isDisabled={!quietHours.isOn}
            label="Quiet until"
            onChange={(to) => {
              void changeQuietHours({ to });
            }}
            value={quietHours.to}
          />
        </div>
        <p className="text-muted-foreground">
          What comes up in between is summed up in one notification afterwards.
        </p>
      </div>
      {/* Only Chrome's notifications have buttons. */}
      {browser.offscreen !== undefined && (
        <div className="flex items-center gap-2 text-xs">
          <Label htmlFor={snoozeId}>Snooze for</Label>
          <NativeSelect
            id={snoozeId}
            onChange={({ target }) => {
              void updateSettings((current) => ({
                ...current,
                snoozeMinutes: Number(target.value),
              }));
            }}
            size="sm"
            value={snoozeMinutes}
          >
            {SNOOZE_MINUTES.map((minutes) => (
              <NativeSelectOption key={minutes} value={minutes}>
                {minutes} min
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      <VolumeSlider
        onChange={async (next) =>
          await updateSettings((current) => ({ ...current, volume: next }))
        }
        volume={volume}
      />
    </section>
  );
};
