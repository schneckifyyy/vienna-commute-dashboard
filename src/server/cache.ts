/**
 * Leichtgewichtiger In-Memory-Cache mit 30s TTL und In-Flight-Deduplizierung (NFR-1.1).
 * Hält Antwortzeiten bei Cache-Hits deutlich unter 5 ms (< 50 ms Zielwert) und schont externe OGD-APIs.
 */
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  cachedAt: number;
}

export class TimedCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private readonly defaultTtlMs: number;

  constructor(defaultTtlMs = 30_000) {
    this.defaultTtlMs = defaultTtlMs;
  }

  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlMs: number = this.defaultTtlMs
  ): Promise<{ data: T; cached: boolean; ageMs: number }> {
    const now = Date.now();
    const existing = this.store.get(key) as CacheEntry<T> | undefined;

    if (existing && existing.expiresAt > now) {
      return {
        data: existing.value,
        cached: true,
        ageMs: now - existing.cachedAt,
      };
    }

    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) {
      const data = await pending;
      return { data, cached: true, ageMs: 0 };
    }

    const promise = (async () => {
      try {
        const fresh = await fetcher();
        const storedAt = Date.now();
        this.store.set(key, {
          value: fresh,
          cachedAt: storedAt,
          expiresAt: storedAt + ttlMs,
        });
        this.pruneExpired(storedAt);
        return fresh;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, promise);
    const data = await promise;
    return { data, cached: false, ageMs: 0 };
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }

  private pruneExpired(now: number): void {
    if (this.store.size < 200) return;
    for (const [k, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(k);
      }
    }
  }
}

export const apiCache = new TimedCache(30_000);
