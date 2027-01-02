import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@hoh-tools/ui/components/field";
import { Input } from "@hoh-tools/ui/components/input";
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
      <h2 className="text-base font-semibold" id={headingId}>
        Notifications
      </h2>
      <FieldGroup>
        <Field>
          <div className="flex flex-wrap items-center gap-2">
            <Switch
              checked={quietHours.isOn}
              id={quietId}
              onCheckedChange={(isOn) => {
                void changeQuietHours({ isOn });
              }}
            />
            <FieldLabel htmlFor={quietId}>Quiet hours</FieldLabel>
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
          <FieldDescription>
            What comes up in between is summed up in one notification
            afterwards.
          </FieldDescription>
        </Field>
        {/* Only Chrome's notifications have buttons. */}
        {browser.offscreen !== undefined && (
          <Field>
            <div className="flex items-center gap-2">
              <FieldLabel htmlFor={snoozeId}>Snooze for</FieldLabel>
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
            <FieldDescription>
              How much later a notification comes back after you press Snooze on
              it.
            </FieldDescription>
          </Field>
        )}
        <VolumeSlider
          onChange={async (next) =>
            await updateSettings((current) => ({ ...current, volume: next }))
          }
          volume={volume}
        />
      </FieldGroup>
    </section>
  );
};
