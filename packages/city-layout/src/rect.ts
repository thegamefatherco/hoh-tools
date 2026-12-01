/** Half-open rectangles `[x, x+w) × [y, y+h)` overlap. */
export const rectsOverlap = (
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean => ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
