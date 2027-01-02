/** The words of an alert: a template the player can edit, with {placeholders}. */

const PLACEHOLDER = /\{(?<name>[a-z]+)\}/gu;

/** Null for what the alert doesn't know, such as the name of an expansion. */
export type TemplateValues = Readonly<Record<string, string | null>>;

const namesIn = (text: string): string[] =>
  [...text.matchAll(PLACEHOLDER)].flatMap(({ groups }) => groups?.name ?? []);

/** Placeholders the alert can't fill, such as a typo; they are shown as written. */
export const unknownPlaceholders = (
  template: string,
  known: readonly string[]
): string[] => [
  ...new Set(namesIn(template).filter((name) => !known.includes(name))),
];

/** Fills a template in. A line that is only about what isn't known is left out. */
export const renderTemplate = (
  template: string,
  values: TemplateValues
): string =>
  template
    .split("\n")
    .filter((line) => {
      const known = namesIn(line).filter((name) => name in values);
      return known.length === 0 || known.some((name) => values[name] !== null);
    })
    .map((line) =>
      line.replaceAll(PLACEHOLDER, (written: string, name: string) =>
        name in values ? (values[name] ?? "") : written
      )
    )
    .join("\n");
