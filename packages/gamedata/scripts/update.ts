/**
 * Regenerates everything derived from the copied game files: checks the sources, runs
 * `buf generate` for the protos (into an emptied `src/proto/generated`, so removed protos leave
 * nothing behind), then every feature extractor. Stops at the first failure.
 *
 * Usage: bun scripts/update.ts (root: `bun run gamedata:update`)
 */
import { rm } from "node:fs/promises";
import path from "node:path";

import { PACKAGE_ROOT } from "./lib.ts";
import { FEATURES } from "./sources.ts";

const run = async (label: string, command: string[]): Promise<void> => {
  process.stdout.write(`\n> ${label}\n`);
  const child = Bun.spawn(command, {
    cwd: PACKAGE_ROOT,
    stderr: "inherit",
    stdout: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) {
    throw new Error(`${label} failed (exit ${code})`);
  }
};

await run("check sources", ["bun", "scripts/check-sources.ts"]);
await rm(path.join(PACKAGE_ROOT, "src", "proto", "generated"), {
  force: true,
  recursive: true,
});
await run("protobuf:generate", ["bun", "run", "protobuf:generate"]);
for (const feature of FEATURES) {
  // One at a time, so the first failing extractor stops the update.
  // oxlint-disable-next-line no-await-in-loop
  await run(`extract ${feature}`, ["bun", `scripts/extract/${feature}.ts`]);
}
process.stdout.write("\nGame data updated.\n");
