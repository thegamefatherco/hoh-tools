const MILLION = 1_000_000;
const TEN_THOUSAND = 10_000;
const THOUSAND = 1000;
const HUNDRED = 100;
const TEN = 10;

/** Compact number: 1.23M, 12.3k, 1,234, 12.3, 1.23. */
export const formatNumber = (value: number): string => {
  if (!Number.isFinite(value)) {
    return "–";
  }
  if (value === 0) {
    return "0";
  }
  const size = Math.abs(value);
  if (size >= MILLION) {
    return `${(value / MILLION).toFixed(2)}M`;
  }
  if (size >= TEN_THOUSAND) {
    return `${(value / THOUSAND).toFixed(1)}k`;
  }
  if (size >= HUNDRED) {
    return Math.round(value).toLocaleString("en-US");
  }
  if (size >= TEN) {
    return value.toFixed(1);
  }
  return value.toFixed(2);
};

/** "12%" from a 0..1 share. */
export const formatShare = (share: number): string =>
  `${Math.round(share * HUNDRED)}%`;
