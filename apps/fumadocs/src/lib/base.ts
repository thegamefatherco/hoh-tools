/** Where the site is served from, without a trailing slash: "" at a domain's root, "/hoh-tools" on GitHub Pages. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/u, "");

const isUnderBase = (path: string): boolean =>
  path === BASE ||
  path.startsWith(`${BASE}/`) ||
  path.startsWith(`${BASE}#`) ||
  path.startsWith(`${BASE}?`);

/**
 * Puts the base in front of a root-relative path. Other URLs, anchors and paths that already have
 * it stay as they are, so it is safe to apply twice.
 */
export const withBase = (path: string): string => {
  const isRootRelative = path.startsWith("/") && !path.startsWith("//");
  return isRootRelative && !isUnderBase(path) ? `${BASE}${path}` : path;
};
