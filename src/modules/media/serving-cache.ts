/**
 * In-process cache for served media bytes. Asset ids are never reused and
 * their bytes never change, so a hit can skip the database entirely; that
 * keeps login slides and video byte-range requests from holding pool
 * connections. Concurrent loads of one id share a single query.
 *
 * Bounded by total bytes (least recently used goes first) and by age, so a
 * deleted asset stops being served from here within `ttlMs`.
 */

export interface MediaCacheOptions {
  maxBytes: number;
  ttlMs: number;
  now?: () => number;
}

interface Entry<T> {
  value: T;
  bytes: number;
  storedAt: number;
}

export interface MediaCache<T> {
  get(id: string, load: () => Promise<T | null>): Promise<T | null>;
  forget(id: string): void;
  readonly size: number;
}

export function createMediaCache<T>(
  sizeOf: (value: T) => number,
  { maxBytes, ttlMs, now = Date.now }: MediaCacheOptions,
): MediaCache<T> {
  // Map keeps insertion order: the first key is the least recently used.
  const entries = new Map<string, Entry<T>>();
  const inFlight = new Map<string, Promise<T | null>>();
  let totalBytes = 0;

  function remove(id: string): void {
    const entry = entries.get(id);
    if (!entry) return;
    entries.delete(id);
    totalBytes -= entry.bytes;
  }

  function store(id: string, value: T): void {
    const bytes = sizeOf(value);
    if (bytes > maxBytes) return;
    remove(id);
    entries.set(id, { value, bytes, storedAt: now() });
    totalBytes += bytes;
    for (const oldest of entries.keys()) {
      if (totalBytes <= maxBytes) break;
      remove(oldest);
    }
  }

  function fresh(id: string): T | undefined {
    const entry = entries.get(id);
    if (!entry) return undefined;
    if (now() - entry.storedAt > ttlMs) {
      remove(id);
      return undefined;
    }
    // Move to the most recently used end.
    entries.delete(id);
    entries.set(id, entry);
    return entry.value;
  }

  return {
    async get(id, load) {
      const hit = fresh(id);
      if (hit !== undefined) return hit;
      const pending = inFlight.get(id);
      if (pending) return pending;
      const request = load()
        .then((value) => {
          // Missing assets are not cached: the id may simply be wrong.
          if (value !== null) store(id, value);
          return value;
        })
        .finally(() => inFlight.delete(id));
      inFlight.set(id, request);
      return request;
    },
    forget: remove,
    get size() {
      return entries.size;
    },
  };
}
