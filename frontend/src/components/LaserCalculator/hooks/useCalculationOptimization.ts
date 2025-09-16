import { useCallback, useRef, useMemo } from 'react';
import { LaserCalculationRequest, LaserCalculationResult } from '@/types';

interface CalculationCache {
  [key: string]: {
    result: LaserCalculationResult;
    timestamp: number;
  };
}

export function useCalculationOptimization() {
  const cacheRef = useRef<CalculationCache>({});
  const lastRequestRef = useRef<string>('');
  const pendingRequestRef = useRef<AbortController | null>(null);

  // Generate cache key from calculation request
  const generateCacheKey = useCallback((request: LaserCalculationRequest): string => {
    return JSON.stringify({
      materialId: request.material.id,
      thickness: request.thickness,
      operation: request.operation,
      engraveDepth: request.engraveDepth,
      quality: request.quality,
    });
  }, []);

  // Check if result is cached and still valid
  const getCachedResult = useCallback((request: LaserCalculationRequest): LaserCalculationResult | null => {
    const key = generateCacheKey(request);
    const cached = cacheRef.current[key];

    if (!cached) return null;

    // Cache valid for 5 minutes
    const maxAge = 5 * 60 * 1000;
    const isValid = Date.now() - cached.timestamp < maxAge;

    if (!isValid) {
      delete cacheRef.current[key];
      return null;
    }

    return cached.result;
  }, [generateCacheKey]);

  // Cache calculation result
  const setCachedResult = useCallback((request: LaserCalculationRequest, result: LaserCalculationResult) => {
    const key = generateCacheKey(request);
    cacheRef.current[key] = {
      result,
      timestamp: Date.now(),
    };

    // Cleanup old cache entries (keep last 50)
    const entries = Object.entries(cacheRef.current);
    if (entries.length > 50) {
      const sortedEntries = entries.sort((a, b) => b[1].timestamp - a[1].timestamp);
      const toKeep = sortedEntries.slice(0, 50);
      cacheRef.current = Object.fromEntries(toKeep);
    }
  }, [generateCacheKey]);

  // Cancel pending requests
  const cancelPendingRequest = useCallback(() => {
    if (pendingRequestRef.current) {
      pendingRequestRef.current.abort();
      pendingRequestRef.current = null;
    }
  }, []);

  // Check if request is duplicate
  const isDuplicateRequest = useCallback((request: LaserCalculationRequest): boolean => {
    const key = generateCacheKey(request);
    return lastRequestRef.current === key;
  }, [generateCacheKey]);

  // Update last request
  const setLastRequest = useCallback((request: LaserCalculationRequest) => {
    lastRequestRef.current = generateCacheKey(request);
  }, [generateCacheKey]);

  // Set pending request controller
  const setPendingRequest = useCallback((controller: AbortController) => {
    pendingRequestRef.current = controller;
  }, []);

  // Clear cache
  const clearCache = useCallback(() => {
    cacheRef.current = {};
  }, []);

  // Get cache stats
  const getCacheStats = useMemo(() => {
    const entries = Object.entries(cacheRef.current);
    return {
      size: entries.length,
      oldestEntry: entries.length > 0 ? Math.min(...entries.map(([, v]) => v.timestamp)) : null,
      newestEntry: entries.length > 0 ? Math.max(...entries.map(([, v]) => v.timestamp)) : null,
    };
  }, [Object.keys(cacheRef.current).length]);

  return {
    getCachedResult,
    setCachedResult,
    cancelPendingRequest,
    isDuplicateRequest,
    setLastRequest,
    setPendingRequest,
    clearCache,
    cacheStats: getCacheStats,
  };
}