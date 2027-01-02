/** With or without an entry. */
export const toggled = (
  entries: readonly string[] | undefined,
  entry: string,
  isIncluded: boolean
): string[] => {
  const others = (entries ?? []).filter((other) => other !== entry);
  return isIncluded ? [...others, entry] : others;
};
