import { describe, expect, test } from "bun:test";

import cityLayoutData from "../src/city-layout/data.json" with { type: "json" };
import negotiationData from "../src/negotiation/data.json" with { type: "json" };
import cityLayoutReference from "./fixtures/city-layout-reference.json" with { type: "json" };
import negotiationReference from "./fixtures/negotiation-reference.json" with { type: "json" };

describe("extracted data equals the reference extract", () => {
  test("city layout", () => {
    expect(cityLayoutData).toEqual(
      cityLayoutReference as typeof cityLayoutData
    );
  });

  test("negotiation", () => {
    expect(negotiationData).toEqual(negotiationReference);
  });
});
