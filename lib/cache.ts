interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

class MemoryTtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): T {
    this.store.set(key, {
      expiresAt: Date.now() + ttlMs,
      value
    });
    this.prune();
    return value;
  }

  private prune() {
    if (this.store.size < 500) return;
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }
}

export const cache = new MemoryTtlCache();

export function cacheKey(namespace: string, params: Record<string, unknown>): string {
  const normalized = Object.keys(params)
    .sort()
    .map((key) => [key, params[key]])
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}:${JSON.stringify(value)}`)
    .join("|");

  return `${namespace}:${normalized}`;
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const hit = cache.get<T>(key);
  if (hit !== undefined) return hit;
  const value = await loader();
  return cache.set(key, value, ttlMs);
}
