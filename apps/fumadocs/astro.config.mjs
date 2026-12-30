import fumadocs from "@fumadocs/astro";
import tailwindcss from "@tailwindcss/vite";
// @ts-check
import { defineConfig } from "astro/config";

export default defineConfig({
  // Set by .github/workflows/docs.yml to where GitHub Pages serves the site; "/" locally.
  base: process.env.DOCS_BASE || "/",
  integrations: [
    fumadocs({
      components: "./src/components/mdx.tsx",
      includeProcessedMarkdown: { output: "function" },
    }),
  ],
  site: process.env.DOCS_SITE || undefined,
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // Its image viewer imports a stylesheet, which Node can't load on its own.
      noExternal: ["fumadocs-ui", "@fumadocs/base-ui"],
    },
  },
});
