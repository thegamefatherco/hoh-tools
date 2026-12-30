/**
 * Fails when a built page links to a page, file or heading that isn't in the build, or leaves out
 * the base path the site is served under.
 *
 * Usage: bun run build && bun run check-links, with the same DOCS_BASE for both.
 */
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

const DIST = path.join(import.meta.dirname, "..", "dist");
const BASE = (process.env.DOCS_BASE ?? "").replace(/\/$/u, "");
const ORIGIN = "https://docs.invalid";

const URL_ATTRIBUTE = /\s(?:href|src)="(?<url>[^"]*)"/gu;
const ID_ATTRIBUTE = /\sid="(?<id>[^"]*)"/gu;
const HEAD_LINKS = /<link rel="(?:modulepreload|preload)"[^>]*>/gu;

const pages = [...new Bun.Glob("**/*.html").scanSync(DIST)].toSorted();
const html = new Map<string, string>(
  await Promise.all(
    pages.map(async (page): Promise<[string, string]> => [
      page,
      await readFile(path.join(DIST, page), "utf-8"),
    ])
  )
);
const ids = new Map(
  [...html].map(([page, source]) => [
    page,
    new Set(
      [...source.matchAll(ID_ATTRIBUTE)].map((match) => match.groups?.id ?? "")
    ),
  ])
);

/** The built file a path under the base is served from, as GitHub Pages does it. */
const fileFor = (pathname: string): string | undefined => {
  const relative = decodeURIComponent(pathname).replace(/^\//u, "");
  return [relative, `${relative}.html`, path.join(relative, "index.html")].find(
    (file) => {
      const full = path.join(DIST, file);
      return existsSync(full) && statSync(full).isFile();
    }
  );
};

const pageUrl = (page: string): string =>
  `${ORIGIN}${BASE}/${page.replace(/index\.html$/u, "")}`;

/** What is wrong with a link, or null. */
const problemOf = (page: string, link: string): string | null => {
  const url = new URL(link, pageUrl(page));
  if (url.origin !== ORIGIN) {
    return null;
  }
  if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) {
    return `misses the base "${BASE}"`;
  }
  const file = fileFor(url.pathname.slice(BASE.length));
  if (file === undefined) {
    return "leads nowhere";
  }
  const heading = decodeURIComponent(url.hash.slice(1));
  return heading === "" || !ids.has(file) || ids.get(file)?.has(heading)
    ? null
    : `has no heading "${heading}"`;
};

const problems = new Set<string>();
let count = 0;
for (const [page, source] of html) {
  for (const match of source
    .replaceAll(HEAD_LINKS, "")
    .matchAll(URL_ATTRIBUTE)) {
    const link = (match.groups?.url ?? "").replaceAll("&amp;", "&");
    count += 1;
    const problem = problemOf(page, link);
    if (problem !== null) {
      problems.add(`${page}: ${link} ${problem}`);
    }
  }
}

if (pages.length === 0) {
  throw new Error("No built pages: run the build first.");
}
if (problems.size > 0) {
  throw new Error(`Broken links:\n${[...problems].join("\n")}`);
}
process.stdout.write(`${count} links on ${pages.length} pages are fine.\n`);
