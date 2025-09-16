/**
 * Client-side Rate Limiting and Feedback
 *
 * Provides client-side rate limiting awareness including:
 * - Rate limit state tracking
 * - User feedback and warnings
 * - Request throttling
 * - Rate limit UI components
 */

import { RateLimitState } from './types';
import { SECURITY_CONFIG } from './config';

/**
 * Rate limit tracker for client-side awareness
 */
class RateLimitTracker {
  private limits: Map<string, RateLimitState> = new Map();
  private listeners: Set<(endpoint: string, state: RateLimitState) => void> = new Set();

  /**
   * Update rate limit state from response headers
   */
  updateFromResponse(endpoint: string, response: Response): RateLimitState | null {
    const remaining = response.headers.get('X-RateLimit-Remaining');
    const limit = response.headers.get('X-RateLimit-Limit');
    const reset = response.headers.get('X-RateLimit-Reset');

    if (!remaining || !limit || !reset) {
      return null;
    }

    const state: RateLimitState = {
      remaining: parseInt(remaining, 10),
      limit: parseInt(limit, 10),
      reset: new Date(parseInt(reset, 10) * 1000),
      isLimited: parseInt(remaining, 10) === 0,
    };

    this.limits.set(endpoint, state);
    this.notifyListeners(endpoint, state);

    return state;
  }

  /**
   * Get current rate limit state for an endpoint
   */
  getState(endpoint: string): RateLimitState | null {
    const state = this.limits.get(endpoint);

    if (!state) {
      return null;
    }

    // Check if reset time has passed
    if (state.reset < new Date()) {
      this.limits.delete(endpoint);
      return null;
    }

    return state;
  }

  /**
   * Check if endpoint is currently limited
   */
  isLimited(endpoint: string): boolean {
    const state = this.getState(endpoint);
    return state?.isLimited ?? false;
  }

  /**
   * Get warning level based on remaining requests
   */
  getWarningLevel(endpoint: string): 'none' | 'warning' | 'critical' {
    const state = this.getState(endpoint);
    if (!state) return 'none';

    const percentage = (state.remaining / state.limit) * 100;

    if (percentage <= (100 - SECURITY_CONFIG.rateLimit.showErrorAt)) {
      return 'critical';
    }

    if (percentage <= (100 - SECURITY_CONFIG.rateLimit.showWarningAt)) {
      return 'warning';
    }

    return 'none';
  }

  /**
   * Subscribe to rate limit updates
   */
  subscribe(listener: (endpoint: string, state: RateLimitState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(endpoint: string, state: RateLimitState): void {
    this.listeners.forEach(listener => listener(endpoint, state));
  }

  /**
   * Clear all rate limit data (e.g., on logout)
   */
  clear(): void {
    this.limits.clear();
  }
}

// Singleton instance
const rateLimitTracker = new RateLimitTracker();

/**
 * Enhanced fetch with rate limit tracking
 */
export async function rateLimitAwareFetch(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  // Check if endpoint is currently rate limited
  if (rateLimitTracker.isLimited(url)) {
    const state = rateLimitTracker.getState(url);
    const resetTime = state?.reset.toLocaleTimeString() || 'unknown';
    throw new RateLimitError(`Rate limit exceeded. Reset at ${resetTime}`, state);
  }

  try {
    const response = await fetch(url, options);

    // Update rate limit state from response headers
    rateLimitTracker.updateFromResponse(url, response);

    // Handle rate limit responses
    if (response.status === 429) {
      const state = rateLimitTracker.getState(url);
      throw new RateLimitError('Rate limit exceeded', state);
    }

    return response;
  } catch (error) {
    if (error instanceof RateLimitError) {
      throw error;
    }
    throw new Error(`Rate-limited fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Rate limit error class
 */
export class RateLimitError extends Error {
  constructor(
    message: string,
    public readonly state: RateLimitState | null = null
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}

/**
 * React hook for rate limit awareness
 */
export function useRateLimit(endpoint: string) {
  const [state, setState] = React.useState<RateLimitState | null>(null);
  const [warningLevel, setWarningLevel] = React.useState<'none' | 'warning' | 'critical'>('none');

  React.useEffect(() => {
    const updateState = (ep: string, newState: RateLimitState) => {
      if (ep === endpoint) {
        setState(newState);
        setWarningLevel(rateLimitTracker.getWarningLevel(endpoint));
      }
    };

    const unsubscribe = rateLimitTracker.subscribe(updateState);

    // Initial state check
    const initialState = rateLimitTracker.getState(endpoint);
    if (initialState) {
      setState(initialState);
      setWarningLevel(rateLimitTracker.getWarningLevel(endpoint));
    }

    return unsubscribe;
  }, [endpoint]);

  const isLimited = rateLimitTracker.isLimited(endpoint);
  const timeUntilReset = state ? Math.max(0, state.reset.getTime() - Date.now()) : 0;

  return {
    state,
    isLimited,
    warningLevel,
    timeUntilReset,
    remainingRequests: state?.remaining ?? null,
    totalLimit: state?.limit ?? null,
  };
}

/**
 * Rate limit warning component
 */
export interface RateLimitWarningProps {
  endpoint: string;
  className?: string;
  showAlways?: boolean;
}

export function RateLimitWarning({ endpoint, className = '', showAlways = false }: RateLimitWarningProps) {
  const { state, warningLevel, isLimited, timeUntilReset } = useRateLimit(endpoint);

  if (!state || (!showAlways && warningLevel === 'none' && !isLimited)) {
    return null;
  }

  const resetTime = new Date(Date.now() + timeUntilReset).toLocaleTimeString();
  const percentage = (state.remaining / state.limit) * 100;

  const getWarningClass = () => {
    switch (warningLevel) {
      case 'critical':
        return 'bg-red-100 border-red-400 text-red-700';
      case 'warning':
        return 'bg-yellow-100 border-yellow-400 text-yellow-700';
      default:
        return 'bg-blue-100 border-blue-400 text-blue-700';
    }
  };

  const getWarningIcon = () => {
    switch (warningLevel) {
      case 'critical':
        return '⚠️';
      case 'warning':
        return '⚡';
      default:
        return 'ℹ️';
    }
  };

  return (
    <div className={`border rounded p-3 ${getWarningClass()} ${className}`}>
      <div className="flex items-center space-x-2">
        <span className="text-lg">{getWarningIcon()}</span>
        <div className="flex-1">
          {isLimited ? (
            <div>
              <p className="font-semibold">Rate limit exceeded</p>
              <p className="text-sm">Try again after {resetTime}</p>
            </div>
          ) : (
            <div>
              <p className="font-semibold">
                {state.remaining} of {state.limit} requests remaining
              </p>
              <p className="text-sm">Resets at {resetTime}</p>
            </div>
          )}
          <div className="mt-2 bg-white/20 rounded-full h-2">
            <div
              className="h-full rounded-full bg-current transition-all duration-300"
              style={{ width: `${Math.max(0, percentage)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Request throttling utility
 */
export class RequestThrottler {
  private pending = new Map<string, Promise<any>>();
  private lastRequest = new Map<string, number>();
  private minInterval: number;

  constructor(minInterval = 1000) {
    this.minInterval = minInterval;
  }

  /**
   * Throttle requests to the same endpoint
   */
  async throttle<T>(key: string, request: () => Promise<T>): Promise<T> {
    // Check if there's already a pending request
    const existing = this.pending.get(key);
    if (existing) {
      return existing;
    }

    // Check minimum interval
    const lastTime = this.lastRequest.get(key) || 0;
    const timeSinceLastRequest = Date.now() - lastTime;

    if (timeSinceLastRequest < this.minInterval) {
      const waitTime = this.minInterval - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    const promise = request();
    this.pending.set(key, promise);
    this.lastRequest.set(key, Date.now());

    try {
      const result = await promise;
      return result;
    } finally {
      this.pending.delete(key);
    }
  }

  /**
   * Clear throttling state
   */
  clear(key?: string): void {
    if (key) {
      this.pending.delete(key);
      this.lastRequest.delete(key);
    } else {
      this.pending.clear();
      this.lastRequest.clear();
    }
  }
}

/**
 * Hook for throttled requests
 */
export function useThrottledRequest(minInterval = 1000) {
  const throttlerRef = React.useRef(new RequestThrottler(minInterval));

  const throttledRequest = React.useCallback(<T>(
    key: string,
    request: () => Promise<T>
  ): Promise<T> => {
    return throttlerRef.current.throttle(key, request);
  }, []);

  const clearThrottle = React.useCallback((key?: string) => {
    throttlerRef.current.clear(key);
  }, []);

  return { throttledRequest, clearThrottle };
}

/**
 * Rate limit progress indicator component
 */
export interface RateLimitProgressProps {
  endpoint: string;
  className?: string;
  showPercentage?: boolean;
}

export function RateLimitProgress({ endpoint, className = '', showPercentage = true }: RateLimitProgressProps) {
  const { state } = useRateLimit(endpoint);

  if (!state) {
    return null;
  }

  const percentage = (state.remaining / state.limit) * 100;
  const isLow = percentage < 20;

  return (
    <div className={`space-y-2 ${className}`}>
      {showPercentage && (
        <div className="flex justify-between text-sm">
          <span>API Usage</span>
          <span className={isLow ? 'text-red-600 font-semibold' : 'text-gray-600'}>
            {state.remaining}/{state.limit}
          </span>
        </div>
      )}
      <div className="bg-gray-200 rounded-full h-2">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isLow ? 'bg-red-500' : percentage < 50 ? 'bg-yellow-500' : 'bg-green-500'
          }`}
          style={{ width: `${Math.max(0, percentage)}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Export the rate limit tracker instance and utilities
 */
export const rateLimit = {
  tracker: rateLimitTracker,
  fetch: rateLimitAwareFetch,
  isLimited: (endpoint: string) => rateLimitTracker.isLimited(endpoint),
  getState: (endpoint: string) => rateLimitTracker.getState(endpoint),
  getWarningLevel: (endpoint: string) => rateLimitTracker.getWarningLevel(endpoint),
  clear: () => rateLimitTracker.clear(),
};

// React import declaration
declare const React: typeof import('react');