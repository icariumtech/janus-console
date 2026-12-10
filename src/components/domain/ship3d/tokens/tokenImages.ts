/**
 * tokenImages - which token images may be drawn, and a cache of their textures (Phase 40 plan 06; D-06, D-15,
 * T-40-18, T-40-19).
 *
 * A token's `image_url` is GM-entered text that becomes a network request, so only a same-origin ABSOLUTE PATH
 * ever reaches the texture loader: one `/`, then anything but a second slash or backslash and no control
 * character (a browser folds `/\t/host` and `/\host` into the protocol-relative `//host`). A scheme, another
 * origin, a data url or a non-string is refused, and the token keeps its type colour (ASVS V5).
 *
 * At most `MAX_TOKEN_IMAGES` distinct images are drawn per deck (UI-SPEC Open Item 10, the GPU cap); a token
 * past the cap or with a bad or failed url keeps its type colour. The cache loads each wanted url once, never
 * retries a failed one, and disposes a texture the moment its url is no longer wanted.
 *
 * Pure of React and of three.js: the loader and the disposer are injected, so this is testable without WebGL.
 */
import type { TokenEntry } from './tokenVisibility';

/** Distinct token images drawn per deck. */
export const MAX_TOKEN_IMAGES = 8;
const MAX_URL_LENGTH = 2048;

/** True for a same-origin absolute path (a single leading `/`); false for everything else, never throws. */
export function isSafeTokenImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length < 2 || url.length > MAX_URL_LENGTH) return false;
  if (url[0] !== '/' || url[1] === '/' || url[1] === '\\') return false;
  for (let i = 0; i < url.length; i += 1) {
    const code = url.charCodeAt(i);
    if (code < 0x20 || code === 0x7f || code === 0x5c) return false;
  }
  return true;
}

function byId(a: TokenEntry, b: TokenEntry): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The entries that share each of the first `MAX_TOKEN_IMAGES` distinct safe image urls, urls taken in token id
 * order. A token on a kept url always joins its group; a token with no image, an unsafe url, or a url past the
 * cap has no group.
 */
export function pickImageGroups(entries: readonly TokenEntry[]): Map<string, TokenEntry[]> {
  const groups = new Map<string, TokenEntry[]>();
  for (const entry of [...(Array.isArray(entries) ? entries : [])].sort(byId)) {
    const url: unknown = entry?.token?.image_url;
    if (!isSafeTokenImageUrl(url)) continue;
    const group = groups.get(url);
    if (group) group.push(entry);
    else if (groups.size < MAX_TOKEN_IMAGES) groups.set(url, [entry]);
  }
  return groups;
}

export interface ImageCacheOptions<T> {
  /** Start loading `url`; call exactly one of `ok` or `fail` later. Only ever called with a safe url. */
  load(url: string, ok: (value: T) => void, fail: () => void): void;
  /** Release a loaded value (a texture). */
  dispose(value: T): void;
  /** Called after an asynchronous load has made a new value available. */
  onChange?: () => void;
}

export interface ImageCache<T> {
  /** Make the cache hold exactly the safe urls in `wanted`: start missing loads, drop and dispose the rest. */
  sync(wanted: Iterable<string>): void;
  /** The loaded values by url. The map keeps its identity until the set of loaded values changes. */
  get(): ReadonlyMap<string, T>;
  /** Dispose every loaded value and ignore every load still in flight. Safe to call twice. */
  dispose(): void;
}

type CacheEntry<T> = { ticket: object; value?: T; state: 'loading' | 'ready' | 'failed' };

export function createImageCache<T>(options: ImageCacheOptions<T>): ImageCache<T> {
  const entries = new Map<string, CacheEntry<T>>();
  let snapshot: ReadonlyMap<string, T> = new Map();
  let disposed = false;

  function refresh(): void {
    const next = new Map<string, T>();
    for (const [url, entry] of entries) if (entry.state === 'ready') next.set(url, entry.value as T);
    snapshot = next;
  }

  function drop(url: string): boolean {
    const entry = entries.get(url);
    if (!entry) return false;
    entries.delete(url);
    if (entry.state === 'ready') options.dispose(entry.value as T);
    return entry.state === 'ready';
  }

  return {
    sync(wanted) {
      if (disposed) return;
      const keep = new Set<string>();
      for (const url of wanted) {
        if (isSafeTokenImageUrl(url) && keep.size < MAX_TOKEN_IMAGES) keep.add(url);
      }
      let changed = false;
      for (const url of [...entries.keys()]) if (!keep.has(url) && drop(url)) changed = true;
      for (const url of keep) {
        if (entries.has(url)) continue;
        const ticket = {};
        entries.set(url, { ticket, state: 'loading' });
        options.load(
          url,
          (value) => {
            const current = entries.get(url);
            // Dropped, replaced or disposed while loading: the value is nobody's, release it.
            if (disposed || !current || current.ticket !== ticket) {
              options.dispose(value);
              return;
            }
            current.state = 'ready';
            current.value = value;
            refresh();
            options.onChange?.();
          },
          () => {
            const current = entries.get(url);
            if (!disposed && current && current.ticket === ticket) current.state = 'failed';
          },
        );
      }
      if (changed) refresh();
    },
    get: () => snapshot,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const url of [...entries.keys()]) drop(url);
      refresh();
    },
  };
}
