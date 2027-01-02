import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import { Input } from "@hoh-tools/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { useId, useState } from "react";

import { LEAD_MINUTES } from "@/lib/alerts/settings";
import type { AlertWhen } from "@/lib/alerts/settings";

const MINUTES_PER_HOUR = 60;
const INHERITED = "inherited";
const AMOUNT = "amount";
/** What an amount starts at, as a share of the limit. */
const FIRST_SHARE = 0.8;

export const whenLabel = (when: AlertWhen, atTheEnd: string): string => {
  if (when.kind === "amount") {
    return `at ${when.amount.toLocaleString("en")}`;
  }
  const { minutes } = when;
  if (minutes === 0) {
    return atTheEnd;
  }
  return minutes < MINUTES_PER_HOUR
    ? `${minutes} min before`
    : `${minutes / MINUTES_PER_HOUR} h before`;
};

const AmountInput = ({
  amount,
  onChange,
}: {
  amount: number;
  onChange: (amount: number) => void;
}) => {
  /** What is being typed; null when that is stored, or no number. */
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      aria-label="Amount"
      className="h-7 w-20 tabular-nums"
      min={1}
      onBlur={() => {
        const next = Math.round(Number(draft));
        if (draft !== null && next >= 1) {
          onChange(next);
        }
        setDraft(null);
      }}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      type="number"
      value={draft ?? amount}
    />
  );
};

/** Picks when an alert comes: at the end, some time before it, or at an amount. */
export const WhenField = ({
  atTheEnd,
  inherited,
  limit,
  onChange,
  when,
}: {
  /** "When it finishes", "When full". */
  atTheEnd: string;
  /** What counts without a choice; left out where there is nothing to fall back to. */
  inherited?: string;
  /** Lets the player pick an amount, up to about this. */
  limit?: number;
  /** Without one, the inherited choice counts. */
  onChange: (when?: AlertWhen) => void;
  when: AlertWhen | undefined;
}) => {
  const id = useId();
  const fallback = inherited === undefined ? "0" : INHERITED;
  const chosen = when?.kind === "amount" ? AMOUNT : when?.minutes.toString();
  return (
    <Field className="w-auto min-w-0">
      <FieldLabel className="text-muted-foreground" htmlFor={id}>
        When
      </FieldLabel>
      <div className="flex items-center gap-2">
        <NativeSelect
          id={id}
          onChange={({ target: { value } }) => {
            if (value === INHERITED) {
              onChange();
            } else if (value === AMOUNT) {
              const amount = Math.max(
                1,
                Math.round((limit ?? 1) * FIRST_SHARE)
              );
              onChange({ amount, kind: "amount" });
            } else {
              onChange({ kind: "before", minutes: Number(value) });
            }
          }}
          size="sm"
          value={chosen ?? fallback}
        >
          {inherited !== undefined && (
            <NativeSelectOption value={INHERITED}>
              Group default ({inherited})
            </NativeSelectOption>
          )}
          {LEAD_MINUTES.map((minutes) => (
            <NativeSelectOption key={minutes} value={minutes}>
              {whenLabel({ kind: "before", minutes }, atTheEnd)}
            </NativeSelectOption>
          ))}
          {limit !== undefined && (
            <NativeSelectOption value={AMOUNT}>At an amount</NativeSelectOption>
          )}
        </NativeSelect>
        {when?.kind === "amount" && (
          <AmountInput
            amount={when.amount}
            onChange={(amount) => {
              onChange({ amount, kind: "amount" });
            }}
          />
        )}
      </div>
    </Field>
  );
};
