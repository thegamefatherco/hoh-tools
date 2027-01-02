/** Resources with a limit, extracted by scripts/extract/resources.ts. */
import resourcesJson from "./data.json" with { type: "json" };
import type { LimitedResource, ResourceData } from "./types.ts";

export type * from "./types.ts";

// The JSON import widens the literal unions; the extractor guarantees the shape.
export const RESOURCE_DATA = resourcesJson as unknown as ResourceData;

export const LIMITED_RESOURCES: readonly LimitedResource[] =
  RESOURCE_DATA.resources;

const RESOURCE_INDEX = new Map(
  LIMITED_RESOURCES.map((resource) => [resource.id, resource])
);

export const limitedResourceById = (id: string): LimitedResource | undefined =>
  RESOURCE_INDEX.get(id);
