import {
  Field,
  FieldDescription,
  FieldTitle,
} from "@hoh-tools/ui/components/field";
import { Slider } from "@hoh-tools/ui/components/slider";
import { useId, useState } from "react";

import { MAX_VOLUME } from "@/lib/alerts/settings";

const VOLUME_STEP = 5;

export const VolumeSlider = ({
  onChange,
  volume,
}: {
  /** Resolves to whether it was saved. */
  onChange: (volume: number) => Promise<boolean>;
  volume: number;
}) => {
  const labelId = useId();
  /** Where the slider was moved to; null once that is stored. */
  const [draft, setDraft] = useState<number | null>(null);
  // Not earlier: with several quick steps, the volume of the first is stored after the last.
  if (draft !== null && draft === volume) {
    setDraft(null);
  }
  const shown = draft ?? volume;
  const save = async (next: number): Promise<void> => {
    if (!(await onChange(next))) {
      setDraft(null);
    }
  };
  return (
    <Field>
      <div className="flex justify-between gap-4">
        <FieldTitle id={labelId}>Sound volume</FieldTitle>
        <span className="tabular-nums">{shown}%</span>
      </div>
      <Slider
        aria-labelledby={labelId}
        max={MAX_VOLUME}
        min={0}
        onValueChange={(value) => {
          const [next] = [value].flat();
          if (next !== undefined) {
            setDraft(next);
          }
        }}
        onValueCommitted={(value) => {
          const [next] = [value].flat();
          if (next !== undefined) {
            void save(next);
          }
        }}
        step={VOLUME_STEP}
        value={[shown]}
      />
      <FieldDescription>
        For the sounds you added. The browser's own sound stays as it is.
      </FieldDescription>
    </Field>
  );
};
