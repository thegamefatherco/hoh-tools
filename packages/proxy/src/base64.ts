const CHUNK = 0x80_00;

/** Base64 of a binary body, in chunks so large responses don't overflow the call stack. */
export const toBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += CHUNK) {
    parts.push(String.fromCodePoint(...bytes.subarray(start, start + CHUNK)));
  }
  return btoa(parts.join(""));
};

/** The bytes of a base64 string; throws when it isn't one. */
export const fromBase64 = (base64: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(base64), (char) => char.codePointAt(0) ?? 0);
