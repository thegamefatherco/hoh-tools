export interface SegmentedOption<T extends string | number> {
  description?: string;
  id: T;
  label: string;
}

/**
 * The option a toggle group reports as pressed. Undefined when the active one was pressed again: the
 * group would turn it off, but one option always counts.
 */
export const pressedOption = <T extends string | number>(
  options: readonly SegmentedOption<T>[],
  pressed: readonly string[]
): SegmentedOption<T> | undefined =>
  options.find(({ id }) => String(id) === pressed[0]);
