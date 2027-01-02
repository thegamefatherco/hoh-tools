import { Field, FieldError, FieldTitle } from "@hoh-tools/ui/components/field";
import { useState } from "react";
import type { ComponentProps } from "react";

import { SoundMenu } from "./sound-menu";

/** The sound menu with its label, and what is wrong with a file that can't be used. */
export const SoundField = (
  props: Omit<ComponentProps<typeof SoundMenu>, "onProblem">
) => {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Field className="w-auto min-w-0 *:w-fit">
      <FieldTitle aria-hidden className="text-muted-foreground leading-snug">
        Sound
      </FieldTitle>
      <SoundMenu {...props} onProblem={setProblem} />
      <FieldError>{problem}</FieldError>
    </Field>
  );
};
