import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    // Raw game exports, test fixtures and build outputs are kept byte-for-byte.
    "packages/negotiation/fixtures/**",
    "packages/negotiation/input/**",
    "packages/negotiation/src/generated/**",
    "packages/city-layout/fixtures/**",
    "packages/city-layout/input/**",
    "packages/city-layout/src/generated/**",
    "packages/equipment/fixtures/**",
    "packages/equipment/input/**",
    "packages/equipment/src/generated/**",
    "packages/protobufs/protos/**",
    "packages/protobufs/src/generated/**",
    // Vendored agent skills, not project code.
    ".agents/**",
    ".claude/skills/**",
  ],
});
