/**
 * geometryKey — a content fingerprint for the scene model (D-14 (c)).
 *
 * The LAN console is served over plain HTTP, which is not a secure context, so the Web Crypto digest API is
 * unavailable. This is a canonical JSON string (object keys sorted) fed to a 53-bit non-cryptographic hash
 * (cyrb53). It only has to tell "same geometry" from "different geometry"; it is not a security boundary.
 */

/** Canonical text of a value: sorted object keys, no whitespace, non-finite numbers tagged. */
function canonical(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : `"${String(value)}"`;
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

/** cyrb53: a 53-bit string hash (two 32-bit lanes mixed together). */
function cyrb53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Hex fingerprint (at most 14 characters) of a value's content, independent of object key order. */
export function geometryKey(value: unknown): string {
  return cyrb53(canonical(value)).toString(16);
}
