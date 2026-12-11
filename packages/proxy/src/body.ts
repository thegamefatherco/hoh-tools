const encoder = new TextEncoder();

const copyView = (view: ArrayBufferView): ArrayBuffer =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;

/**
 * Copies a request body the page is sending. Buffers are copied before the first `await`, so
 * synchronously: the page reusing its buffer afterwards can't change what was captured.
 * Bodies that can't be read without consuming them (streams, form data) give `undefined`.
 * Never rejects.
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
 * The body of a fetch call, read without touching what the page sends: `init.body` wins, as it
 * does in fetch itself, otherwise a clone of the `Request`. Call it before the original fetch,
 * which consumes the request; the clone is taken synchronously.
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
