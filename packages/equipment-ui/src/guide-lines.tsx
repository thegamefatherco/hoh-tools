import { createLine, GUIDE_LIMITS } from "@hoh-tools/equipment/guides";
import type {
  BuildGuide,
  GuideLine,
  LineList,
} from "@hoh-tools/equipment/guides";
import { Button } from "@hoh-tools/ui/components/button";
import { Input } from "@hoh-tools/ui/components/input";
import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { GuideSection } from "./guide-section.tsx";
import { LINE_TITLES } from "./guide-text.ts";
import type { GuideChange } from "./use-guides.ts";

const PLACEHOLDERS: Readonly<Record<LineList, string>> = {
  cons: "When is this hero a bad choice, and why?",
  pros: "When is this hero a good choice, and why?",
};

/** The pros or the cons, one short text each. */
export const LinesEditor = ({
  guide,
  list,
  onChange,
}: {
  guide: BuildGuide;
  list: LineList;
  onChange: (change: GuideChange) => void;
}) => {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const lines = guide[list];
  const title = LINE_TITLES[list];
  const isFull = lines.length >= GUIDE_LIMITS.lines;
  const update = (change: (lines: GuideLine[]) => GuideLine[]): void => {
    onChange((current) => ({ ...current, [list]: change(current[list]) }));
  };
  const removeLine = (id: string): void => {
    update((current) => current.filter((line) => line.id !== id));
  };
  const add = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (text.trim() !== "" && !isFull) {
      const line = createLine(text.trim());
      update((current) => [...current, line]);
      setText("");
      // Adding disables the button: keep the keyboard ready for the next line.
      inputRef.current?.focus();
    }
  };
  return (
    <GuideSection title={title}>
      <ul className="flex flex-col gap-1">
        {lines.map((line, index) => (
          <li className="flex items-center gap-1" key={line.id}>
            <Input
              aria-label={`${title}, line ${index + 1}`}
              maxLength={GUIDE_LIMITS.line}
              onChange={(event) => {
                const { value } = event.target;
                update((current) =>
                  current.map((other) =>
                    other.id === line.id ? { ...other, text: value } : other
                  )
                );
              }}
              value={line.text}
            />
            <Button
              aria-label={`Remove line ${index + 1} from ${title}`}
              onClick={() => {
                removeLine(line.id);
              }}
              size="icon-sm"
              title="Remove"
              variant="ghost"
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <form className="flex items-center gap-1" onSubmit={add}>
        <Input
          aria-label={`Add to ${title}`}
          disabled={isFull}
          maxLength={GUIDE_LIMITS.line}
          onChange={(event) => {
            setText(event.target.value);
          }}
          placeholder={
            isFull
              ? `No more than ${GUIDE_LIMITS.lines} lines`
              : PLACEHOLDERS[list]
          }
          ref={inputRef}
          value={text}
        />
        <Button
          aria-label={`Add line to ${title}`}
          disabled={isFull || text.trim() === ""}
          size="icon-sm"
          title="Add"
          type="submit"
          variant="outline"
        >
          <Plus aria-hidden />
        </Button>
      </form>
    </GuideSection>
  );
};
