import { Button } from "@hoh-tools/ui/components/button";
import { Field, FieldError, FieldLabel } from "@hoh-tools/ui/components/field";
import { Input } from "@hoh-tools/ui/components/input";
import { Textarea } from "@hoh-tools/ui/components/textarea";
import { useId, useRef, useState } from "react";

import type { AlertDefinition } from "@/lib/alerts/alert-definitions";
import {
  renderTemplate,
  unknownPlaceholders,
} from "@/lib/alerts/alert-template";
import type { TemplateValues } from "@/lib/alerts/alert-template";
import type { ResolvedRule } from "@/lib/alerts/settings";

interface AlertText {
  message: string;
  title: string;
}

const Preview = ({
  text,
  values,
}: {
  text: AlertText;
  values: TemplateValues;
}) => (
  <figure className="grid gap-1.5">
    <figcaption className="text-muted-foreground">Looks like</figcaption>
    <div className="bg-muted p-2">
      <p className="font-medium">{renderTemplate(text.title, values)}</p>
      <p className="whitespace-pre-line">
        {renderTemplate(text.message, values)}
      </p>
    </div>
  </figure>
);

/** The title and the message of an alert, with what they look like. Saved when a field is left. */
export const TextFields = ({
  definition,
  onChange,
  rule,
  values,
}: {
  definition: AlertDefinition;
  /** Undefined goes back to the alert's own words. */
  onChange: (text: Partial<AlertText>) => void;
  rule: ResolvedRule;
  /** Made-up ones, for the preview. */
  values: TemplateValues;
}) => {
  const titleId = useId();
  const messageId = useId();
  const problemId = useId();
  const titleField = useRef<HTMLInputElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  /** The field a placeholder goes into: the one the player was in last. */
  const [active, setActive] = useState<keyof AlertText>("message");
  /** What is being written; saved, it comes back with the rule. */
  const [draft, setDraft] = useState<Partial<AlertText>>({});
  const text: AlertText = {
    message: draft.message ?? rule.message,
    title: draft.title ?? rule.title,
  };
  const placeholders = Object.keys(definition.sample);
  const unknown = unknownPlaceholders(
    `${text.title}\n${text.message}`,
    placeholders
  );
  const isWrong = (field: keyof AlertText): boolean =>
    unknownPlaceholders(text[field], placeholders).length > 0;
  const isOwn =
    text.title !== definition.title || text.message !== definition.message;

  const save = (field: keyof AlertText): void => {
    const value = draft[field];
    if (value !== undefined && value !== rule[field]) {
      // An emptied field gets the alert's own words back.
      onChange({ [field]: value.trim() === "" ? undefined : value });
    }
    if (value?.trim() === "") {
      setDraft((current) => ({ ...current, [field]: undefined }));
    }
  };
  const insert = (name: string): void => {
    const field =
      active === "title" ? titleField.current : messageField.current;
    if (field === null) {
      return;
    }
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const added = `{${name}}`;
    setDraft((current) => ({
      ...current,
      [active]: field.value.slice(0, start) + added + field.value.slice(end),
    }));
    field.focus();
    // After the field shows the new text, which moves the cursor to its end.
    requestAnimationFrame(() => {
      field.setSelectionRange(start + added.length, start + added.length);
    });
  };

  return (
    <>
      <Field data-invalid={isWrong("title")}>
        <FieldLabel className="text-muted-foreground" htmlFor={titleId}>
          Title
        </FieldLabel>
        <Input
          aria-describedby={isWrong("title") ? problemId : undefined}
          aria-invalid={isWrong("title")}
          id={titleId}
          onBlur={() => {
            save("title");
          }}
          onChange={({ target: { value } }) => {
            setDraft((current) => ({ ...current, title: value }));
          }}
          onFocus={() => {
            setActive("title");
          }}
          ref={titleField}
          value={text.title}
        />
      </Field>
      <Field data-invalid={isWrong("message")}>
        <FieldLabel className="text-muted-foreground" htmlFor={messageId}>
          Message
        </FieldLabel>
        <Textarea
          aria-describedby={isWrong("message") ? problemId : undefined}
          aria-invalid={isWrong("message")}
          id={messageId}
          onBlur={() => {
            save("message");
          }}
          onChange={({ target: { value } }) => {
            setDraft((current) => ({ ...current, message: value }));
          }}
          onFocus={() => {
            setActive("message");
          }}
          ref={messageField}
          value={text.message}
        />
      </Field>
      <div
        aria-label="Insert"
        className="flex flex-wrap items-center gap-1"
        role="group"
      >
        <span aria-hidden className="text-muted-foreground">
          Insert:
        </span>
        {placeholders.map((name) => (
          <Button
            key={name}
            onClick={() => {
              insert(name);
            }}
            size="xs"
            variant="outline"
          >
            {`{${name}}`}
          </Button>
        ))}
        {isOwn && (
          <Button
            onClick={() => {
              setDraft({});
              onChange({ message: undefined, title: undefined });
            }}
            size="xs"
            variant="ghost"
          >
            Reset the text
          </Button>
        )}
      </div>
      {unknown.length > 0 && (
        <FieldError id={problemId}>
          {unknown.map((name) => `{${name}}`).join(", ")}{" "}
          {unknown.length === 1 ? "is" : "are"} not known and will show as
          written.
        </FieldError>
      )}
      <Preview text={text} values={values} />
    </>
  );
};
