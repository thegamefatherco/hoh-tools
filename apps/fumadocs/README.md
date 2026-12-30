# Docs

The HoH Tools documentation: an [Astro](https://astro.build) site with [Fumadocs](https://fumadocs.dev), published to <https://thegamefatherco.github.io/hoh-tools/> by [`docs.yml`](../../.github/workflows/docs.yml).

```bash
bun run dev
```

The guides are in `content/docs`. Link to other pages as `/docs/…`: the base path is added when the site is built.

## Check links

```bash
bun run build
```

```bash
bun run check-links
```

To check the site as GitHub Pages serves it, set `DOCS_BASE=/hoh-tools` for both commands.

## Screenshots

The guides' screenshots are taken from the built extension, filled with the game data committed in this repository. Take them again after changing a tool's UI:

```bash
bun run --cwd ../extension build
```

```bash
bun run screenshots
```

Add names to retake only some, for example `bun run screenshots city equipment/sell`. The first run may need `bunx playwright install chromium`. The steps for each picture are in `scripts/screenshots/capture.ts`. Look through the new pictures before you commit them.
