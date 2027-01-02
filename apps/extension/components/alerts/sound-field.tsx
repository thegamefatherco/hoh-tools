import { useState } from "react";
import type { ComponentProps } from "react";

import { SoundMenu } from "./sound-menu";

/** The sound menu with its label, and what is wrong with a file that can't be used. */
export const SoundField = (
  props: Omit<ComponentProps<typeof SoundMenu>, "onProblem">
) => {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="grid min-w-0 justify-items-start gap-1.5">
      <span aria-hidden className="text-muted-foreground">
        Sound
      </span>
      <SoundMenu {...props} onProblem={setProblem} />
      {problem !== null && (
        <p className="text-destructive" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
};
