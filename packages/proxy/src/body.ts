const encoder = new TextEncoder();

const copyView = (view: ArrayBufferView): ArrayBuffer =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;

/**
 * Copies a request body synchronously, so the page reusing its buffer can't change it. Streams
 * and form data give `undefined`. Never rejects.
 */
export const snapshotBody = async (
  body?: unknown
): Promise<ArrayBuffer | undefined> => {
  if (body instanceof ArrayBuffer) {
    return copyView(new Uint8Array(body));
  }
  if (ArrayBuffer.isView(body)) {
    return copyView(body);
  }
  if (typeof body === "string" || body instanceof URLSearchParams) {
    return copyView(encoder.encode(String(body)));
  }
  if (body instanceof Blob) {
    // A Blob never changes, so it can be read later.
    try {
      return await body.arrayBuffer();
    } catch {
      return undefined;
    }
  }
  return undefined;
};

const readRequest = async (
  request: Request
): Promise<ArrayBuffer | undefined> => {
  try {
    return await request.arrayBuffer();
  } catch {
    return undefined;
  }
};

/**
 * A fetch call's body (`init.body`, else a clone of the `Request`). Call it before the original
 * fetch, which consumes the request.
 */
export const snapshotFetchBody = async (
  input: unknown,
  init?: { body?: unknown }
): Promise<ArrayBuffer | undefined> => {
  try {
    if (init?.body !== undefined && init.body !== null) {
      return await snapshotBody(init.body);
    }
    if (input instanceof Request && input.body !== null) {
      return await readRequest(input.clone());
    }
  } catch {
    // An unreadable body is left out; the request itself is never affected.
  }
  return undefined;
};
