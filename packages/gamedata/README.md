# @hoh-tools/gamedata

Everything copied out of the game, and everything derived from it:

| Folder | What | Copied from `hoh-protos/output/<world>/<version>/` |
| --- | --- | --- |
| `game.json` | World and game version of the copied files. The only version string in the repo. | — |
| `gamedesign/` | Game design DTOs the extractors read | `gamedesign/` |
| `loca/` | English loca, one file per prefix | `loca/by_prefix/` |
| `startup/` | Startup-response DTOs (Treasure Hunt difficulties) | `startup/` |
| `proto/` | Message protos | `proto/` |
| `icons/<feature>/` | Icon PNGs the features' `build:icons` scripts read | `unpacked/` (pick by hand) |
| `src/<feature>/data.json` | Compact data per feature, **generated** by `scripts/extract/<feature>.ts` | — |
| `src/proto/generated/` | protobuf-ts message types, **generated** by `buf generate` | — |

`scripts/sources.ts` lists every file the extractors read. The extractors cannot read anything else.

## Updating to a new game version

1. Set `version` (and `world` if needed) in `game.json`.
2. See what to copy:

   ```bash
   bun run --filter @hoh-tools/gamedata check-sources --list
   ```

   Copy those files, plus `proto/**`, into this package. Copy new icons into `icons/<feature>/` if needed.

3. Regenerate everything (checks the sources, runs `buf generate`, then every extractor):

   ```bash
   bun run gamedata:update
   ```

4. If icons changed, run `bun run build:icons` in the feature package (`equipment`, `negotiation`, `city-layout`, `events-ui`). Then run `bun run test`.

`check-sources` fails on a missing file and names where it comes from. It also lists copied files that nothing reads, so you can delete them.

## Using the data

```ts
import { GAME_DATA } from "@hoh-tools/gamedata/equipment";
import { BATTLE_DATA } from "@hoh-tools/gamedata/battles";
import { EVENT_DATA } from "@hoh-tools/gamedata/events";
import { readCityEvents } from "@hoh-tools/gamedata/proto/city-events";
```

The feature packages (`@hoh-tools/equipment/data`, …) wrap this data with their lookups. App code imports those, not this package.

## Adding a source file

Add the file name to the feature's entry in `scripts/sources.ts`, read it in the extractor through `sourceReader(feature)`, copy the file, and run `bun run gamedata:update`.

## Other scripts

- `bun run decode-capture <capture.json> [--endpoints <endpoints.json>]`: decodes a game-call log exported from the extension.
- `bun run protobuf:lint`: lints `proto/`.
