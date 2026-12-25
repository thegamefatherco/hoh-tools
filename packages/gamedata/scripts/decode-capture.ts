/**
 * Decodes a game-call log exported from the extension's Equipment tool ("Game call recorder")
 * into readable JSON: each request by its endpoint's request type, and each response as a
 * `WrappedResponse` with the push messages of its root context unpacked.
 *
 *   bun scripts/decode-capture.ts <capture.json> [--endpoints <endpoints.json>] [--out <file>]
 *
 * `--endpoints` is hoh-protos' `output/<world>/<version>/api/endpoints.json` (path → request and
 * response types). Without it, requests are left as base64.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { base64decode, MessageType } from "@protobuf-ts/runtime";
import type { IMessageType, JsonValue } from "@protobuf-ts/runtime";

import { collectPushes } from "../src/proto/equipment-events.ts";
import { WrappedResponse } from "../src/proto/generated/ts/communication.ts";

interface CaptureEntry {
  at: number;
  event: string;
  method?: string;
  pathname: string;
  request?: string;
  response?: string;
  responseLength: number;
  server: string;
}

interface Endpoint {
  path: string;
  request_type: string | null;
  response_type: string | null;
}

const GENERATED_DIR = path.join(import.meta.dir, "../src/proto/generated/ts");

const listModules = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return listModules(full);
    }
    return entry.name.endsWith(".ts") ? [full] : [];
  });

/** Every generated message type, by its protobuf type name. */
const loadRegistry = async (): Promise<Map<string, IMessageType<object>>> => {
  const registry = new Map<string, IMessageType<object>>();
  const modules = await Promise.all(
    listModules(GENERATED_DIR).map(
      async (file) => (await import(file)) as Record<string, unknown>
    )
  );
  for (const exports of modules) {
    for (const value of Object.values(exports)) {
      if (value instanceof MessageType) {
        registry.set(value.typeName, value as IMessageType<object>);
      }
    }
  }
  return registry;
};

const loadEndpoints = (file: string | undefined): Map<string, Endpoint> => {
  if (file === undefined) {
    return new Map();
  }
  const { endpoints } = JSON.parse(readFileSync(file, "utf-8")) as {
    endpoints: Endpoint[];
  };
  return new Map(endpoints.map((endpoint) => [endpoint.path, endpoint]));
};

const typeNameOf = (typeUrl: string): string =>
  typeUrl.slice(typeUrl.lastIndexOf("/") + 1);

const failure = (error: unknown, base64: string): JsonValue => ({
  base64,
  error: error instanceof Error ? error.message : String(error),
});

const main = async (): Promise<void> => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      endpoints: { type: "string" },
      out: { type: "string" },
    },
  });
  const [input] = positionals;
  if (input === undefined) {
    throw new Error(
      "Usage: bun scripts/decode-capture.ts <capture.json> [--endpoints <endpoints.json>] [--out <file>]"
    );
  }

  const registry = await loadRegistry();
  const typeRegistry = [...registry.values()];
  const endpoints = loadEndpoints(values.endpoints);
  const { entries } = JSON.parse(readFileSync(input, "utf-8")) as {
    entries: CaptureEntry[];
  };

  const decodeAs = (typeName: string, base64: string): JsonValue => {
    const type = registry.get(typeName);
    if (type === undefined) {
      return { base64, error: `Unknown type ${typeName}` };
    }
    try {
      return type.toJson(type.fromBinary(base64decode(base64)), {
        emitDefaultValues: false,
        typeRegistry,
      });
    } catch (error) {
      return failure(error, base64);
    }
  };

  const decodeResponse = (base64: string): JsonValue => {
    try {
      const wrapped = WrappedResponse.fromBinary(base64decode(base64));
      return {
        compressedBytes: wrapped.compressed.length,
        pushes: collectPushes(wrapped).map((any) => typeNameOf(any.type_url)),
        responseType:
          wrapped.response === undefined
            ? null
            : typeNameOf(wrapped.response.type_url),
        wrapped: WrappedResponse.toJson(wrapped, { typeRegistry }),
      };
    } catch (error) {
      return failure(error, base64);
    }
  };

  const decoded = entries.map((entry) => {
    const endpoint = endpoints.get(entry.pathname);
    const requestType = endpoint?.request_type ?? null;
    let request: JsonValue = null;
    if (entry.request !== undefined) {
      request =
        requestType === null
          ? { base64: entry.request }
          : decodeAs(requestType, entry.request);
    }
    return {
      at: new Date(entry.at).toISOString(),
      pathname: entry.pathname,
      request,
      requestType,
      response:
        entry.response === undefined
          ? { omittedBase64Length: entry.responseLength }
          : decodeResponse(entry.response),
      server: entry.server,
    };
  });

  const output = JSON.stringify(decoded, null, 2);
  if (values.out === undefined) {
    process.stdout.write(`${output}\n`);
  } else {
    writeFileSync(values.out, output);
    process.stdout.write(`Decoded ${decoded.length} calls to ${values.out}\n`);
  }
};

await main();
