import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    // Raw game exports, test fixtures and build outputs are kept byte-for-byte.
    "packages/gamedata/gamedesign/**",
    "packages/gamedata/loca/**",
    "packages/gamedata/startup/**",
    "packages/gamedata/proto/**",
    "packages/gamedata/src/*/data.json",
    "packages/gamedata/src/proto/generated/**",
    "packages/gamedata/tests/fixtures/**",
    "packages/negotiation/fixtures/**",
    "packages/negotiation/src/generated/**",
    "packages/city-layout/fixtures/**",
    "packages/equipment/fixtures/**",
    // Vendored agent skills, not project code.
    ".agents/**",
    ".claude/skills/**",
  ],
});
