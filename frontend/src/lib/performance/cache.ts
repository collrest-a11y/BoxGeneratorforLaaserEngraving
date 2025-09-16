/**
 * Frontend caching strategies and utilities
 * Provides client-side caching for API responses, computed values, and UI state
 */

export interface CacheOptions {
  ttl?: number; // Time to live in milliseconds
  maxSize?: number; // Maximum number of entries
  persistToStorage?: boolean; // Store in localStorage/sessionStorage
  storageKey?: string; // Key for storage persistence
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl?: number;
  accessCount: number;
  lastAccessed: number;
}

/**
 * Memory-based cache with TTL and LRU eviction
 */
export class MemoryCache<T = any> {
  private cache = new Map<string, CacheEntry<T>>();
  private maxSize: number;
  private defaultTTL?: number;

  constructor(options: CacheOptions = {}) {
    this.maxSize = options.maxSize ?? 100;
    this.defaultTTL = options.ttl;
  }

  set(key: string, data: T, ttl?: number): void {
    const now = Date.now();
    const entry: CacheEntry<T> = {
      data,
      timestamp: now,
      ttl: ttl ?? this.defaultTTL,
      accessCount: 0,
      lastAccessed: now,
    };

    // Remove expired entries if we're at capacity
    if (this.cache.size >= this.maxSize) {
      this.evictLRU();
    }

    this.cache.set(key, entry);
  }

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;

    const now = Date.now();

    // Check if entry is expired
    if (entry.ttl && now - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return undefined;
    }

    // Update access statistics
    entry.accessCount++;
    entry.lastAccessed = now;

    return entry.data;
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  private evictLRU(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.lastAccessed < oldestTime) {
        oldestTime = entry.lastAccessed;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }
}

/**
 * Persistent cache using localStorage/sessionStorage
 */
export class PersistentCache<T = any> {
  private memoryCache: MemoryCache<T>;
  private storageKey: string;
  private useSessionStorage: boolean;

  constructor(options: CacheOptions & { useSessionStorage?: boolean } = {}) {
    this.memoryCache = new MemoryCache<T>(options);
    this.storageKey = options.storageKey ?? 'app-cache';
    this.useSessionStorage = options.useSessionStorage ?? false;
    this.loadFromStorage();
  }

  private get storage(): Storage {
    return this.useSessionStorage ? sessionStorage : localStorage;
  }

  set(key: string, data: T, ttl?: number): void {
    this.memoryCache.set(key, data, ttl);
    this.saveToStorage();
  }

  get(key: string): T | undefined {
    return this.memoryCache.get(key);
  }

  has(key: string): boolean {
    return this.memoryCache.has(key);
  }

  delete(key: string): boolean {
    const result = this.memoryCache.delete(key);
    this.saveToStorage();
    return result;
  }

  clear(): void {
    this.memoryCache.clear();
    try {
      this.storage.removeItem(this.storageKey);
    } catch (error) {
      console.warn('Failed to clear persistent cache:', error);
    }
  }

  private loadFromStorage(): void {
    try {
      const stored = this.storage.getItem(this.storageKey);
      if (stored) {
        const data = JSON.parse(stored);
        // Restore cache entries, filtering out expired ones
        const now = Date.now();
        for (const [key, entry] of Object.entries(data)) {
          const cacheEntry = entry as CacheEntry<T>;
          if (!cacheEntry.ttl || now - cacheEntry.timestamp <= cacheEntry.ttl) {
            this.memoryCache.set(key, cacheEntry.data, cacheEntry.ttl);
          }
        }
      }
    } catch (error) {
      console.warn('Failed to load persistent cache:', error);
    }
  }

  private saveToStorage(): void {
    try {
      const cacheData: Record<string, CacheEntry<T>> = {};
      // Export non-expired entries
      const now = Date.now();

      // We need to access the private cache, so we'll use a workaround
      const entries = this.getAllEntries();
      for (const [key, entry] of entries) {
        if (!entry.ttl || now - entry.timestamp <= entry.ttl) {
          cacheData[key] = entry;
        }
      }

      this.storage.setItem(this.storageKey, JSON.stringify(cacheData));
    } catch (error) {
      console.warn('Failed to save persistent cache:', error);
    }
  }

  private getAllEntries(): [string, CacheEntry<T>][] {
    // This is a workaround since we can't access private members
    const entries: [string, CacheEntry<T>][] = [];
    // We'll need to refactor this or make the cache accessible
    return entries;
  }
}

/**
 * API response cache with smart invalidation
 */
export class APICache {
  private cache: MemoryCache<any>;
  private dependencyMap = new Map<string, Set<string>>();

  constructor(options: CacheOptions = {}) {
    this.cache = new MemoryCache(options);
  }

  setResponse(url: string, data: any, dependencies?: string[], ttl?: number): void {
    this.cache.set(url, data, ttl);

    if (dependencies) {
      for (const dep of dependencies) {
        if (!this.dependencyMap.has(dep)) {
          this.dependencyMap.set(dep, new Set());
        }
        this.dependencyMap.get(dep)!.add(url);
      }
    }
  }

  getResponse(url: string): any {
    return this.cache.get(url);
  }

  invalidateByDependency(dependency: string): void {
    const dependentUrls = this.dependencyMap.get(dependency);
    if (dependentUrls) {
      for (const url of dependentUrls) {
        this.cache.delete(url);
      }
      this.dependencyMap.delete(dependency);
    }
  }

  invalidateByPattern(pattern: RegExp): void {
    const keysToDelete: string[] = [];

    // We need a way to iterate over cache keys
    // This would require exposing cache keys from MemoryCache

    for (const key of keysToDelete) {
      this.cache.delete(key);
    }
  }
}

/**
 * Computed value cache with dependency tracking
 */
export class ComputedCache<T = any> {
  private cache = new Map<string, { value: T; dependencies: any[]; timestamp: number }>();

  compute<Args extends any[]>(
    key: string,
    computeFn: (...args: Args) => T,
    dependencies: Args,
    ttl?: number
  ): T {
    const cached = this.cache.get(key);
    const now = Date.now();

    // Check if cache is valid
    if (cached) {
      const isExpired = ttl && now - cached.timestamp > ttl;
      const dependenciesChanged = !this.arraysEqual(cached.dependencies, dependencies);

      if (!isExpired && !dependenciesChanged) {
        return cached.value;
      }
    }

    // Compute new value
    const value = computeFn(...dependencies);
    this.cache.set(key, {
      value,
      dependencies: [...dependencies],
      timestamp: now,
    });

    return value;
  }

  private arraysEqual(a: any[], b: any[]): boolean {
    if (a.length !== b.length) return false;
    return a.every((val, index) => val === b[index]);
  }

  clear(): void {
    this.cache.clear();
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }
}

// Global cache instances
export const apiCache = new APICache({ maxSize: 200, ttl: 5 * 60 * 1000 }); // 5 minutes
export const computedCache = new ComputedCache();
export const uiStateCache = new PersistentCache({
  maxSize: 50,
  storageKey: 'ui-state-cache',
  useSessionStorage: true
});

/**
 * Cache-aware fetch wrapper
 */
export async function cachedFetch(
  url: string,
  options: RequestInit & {
    cacheTTL?: number;
    dependencies?: string[];
    skipCache?: boolean;
  } = {}
): Promise<any> {
  const { cacheTTL, dependencies, skipCache, ...fetchOptions } = options;
  const cacheKey = url + JSON.stringify(fetchOptions);

  // Check cache first
  if (!skipCache) {
    const cached = apiCache.getResponse(cacheKey);
    if (cached) {
      return cached;
    }
  }

  // Fetch data
  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // Cache the response
    apiCache.setResponse(cacheKey, data, dependencies, cacheTTL);

    return data;
  } catch (error) {
    console.error('Cached fetch failed:', error);
    throw error;
  }
}

/**
 * React hook for cached API calls
 */
export function useCachedAPI<T>(
  url: string | null,
  options: {
    dependencies?: React.DependencyList;
    ttl?: number;
    skipCache?: boolean;
  } = {}
) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);

  React.useEffect(() => {
    if (!url) return;

    setLoading(true);
    setError(null);

    cachedFetch(url, {
      cacheTTL: options.ttl,
      skipCache: options.skipCache,
    })
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((err) => {
        setError(err);
        setData(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [url, ...(options.dependencies ?? [])]);

  return { data, loading, error, refetch: () => {
    if (url) {
      cachedFetch(url, { skipCache: true }).then(setData).catch(setError);
    }
  }};
}

// Re-export React for the hook
import React from 'react';