/* oxlint-disable no-bitwise, unicorn/prefer-math-trunc -- mulberry32 relies on 32-bit wraparound (`| 0`), which Math.trunc does not do */
const MULBERRY_INCREMENT = 0x6d_2b_79_f5;
const UINT32_RANGE = 4_294_967_296;

/** Seeded PRNG (mulberry32), the same as the reference: identical seeds give identical runs. */
export const mulberry32 = (seed: number): (() => number) => {
  let state = seed | 0;
  return () => {
    state = (state + MULBERRY_INCREMENT) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };
};
