/** The captured startup (`startup/*.json`) as the response the game sent, for tests. */
import path from "node:path";

import { base64encode, MessageType } from "@protobuf-ts/runtime";
import type { IMessageType, JsonValue } from "@protobuf-ts/runtime";

import { WrappedResponse } from "../src/proto/generated/ts/communication.ts";
import { Any } from "../src/proto/generated/ts/google/protobuf/any.ts";

const ROOT = path.join(import.meta.dirname, "..");
const GENERATED = path.join(ROOT, "src", "proto", "generated", "ts");

/** Every generated message type: a push can hold any of them. */
const loadTypes = async (): Promise<IMessageType<object>[]> => {
  const files = await Array.fromAsync(
    new Bun.Glob("**/*.ts").scan({ absolute: true, cwd: GENERATED })
  );
  const modules = await Promise.all(
    files.map(async (file) => (await import(file)) as Record<string, unknown>)
  );
  return modules
    .flatMap((module) => Object.values(module))
    .filter((value) => value instanceof MessageType);
};

/** A startup response (base64) with the pushes of the named files, such as "InventoryDTO". */
export const encodeStartup = async (names: string[]): Promise<string> => {
  const typeRegistry = await loadTypes();
  const files = await Promise.all(
    names.map(
      async (name) =>
        (await Bun.file(
          path.join(ROOT, "startup", `${name}.json`)
        ).json()) as JsonValue[]
    )
  );
  const messages = files
    .flat()
    .map((push) =>
      Any.fromJson(push, { ignoreUnknownFields: true, typeRegistry })
    );
  return base64encode(
    WrappedResponse.toBinary(
      WrappedResponse.create({ root_context: { messages } })
    )
  );
};
