import { expect, test } from "bun:test";

import { gamePageHost } from "./game-urls";

test("the game's page is on world 0 of the server's market", () => {
  expect(gamePageHost("un1")).toBe("un0");
  expect(gamePageHost("zz1")).toBe("zz0");
  expect(gamePageHost("un12")).toBe("un0");
  expect(gamePageHost("un0")).toBe("un0");
});
