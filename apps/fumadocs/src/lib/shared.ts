import { createGetUrl } from "fumadocs-core/source";

import { withBase } from "./base";

export const appName = "HoH Tools";
export const appDescription = "Helpers for Heroes of History.";
export const docsRoute = withBase("/docs");
export const docsImageRoute = withBase("/og/docs");

const gitConfig = {
  branch: "main",
  /** The docs content, from the root of the repository. */
  contentPath: "apps/fumadocs/content/docs",
  repo: "hoh-tools",
  user: "thegamefatherco",
} as const;

export const repositoryUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

/** A docs page's source on GitHub. */
export const getPageSourceUrl = (path: string): string =>
  `${repositoryUrl}/blob/${gitConfig.branch}/${gitConfig.contentPath}/${encodeURI(path)}`;

const getDocsUrl = createGetUrl(docsRoute);

export function getPageMarkdownUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs];
  if (segments.length === 0) {
    segments.push("index.md");
  } else {
    segments[segments.length - 1] += ".md";
  }

  return { segments, url: getDocsUrl(segments, page.locale) };
}

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "image.webp"];

  return { segments, url: getImageUrl(segments, page.locale) };
}
