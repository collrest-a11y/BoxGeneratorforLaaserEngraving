/**
 * Performance optimization utilities for large parameter sets and complex state
 */

import { createSlice, PayloadAction, Middleware, MiddlewareAPI, Dispatch, AnyAction } from '@reduxjs/toolkit';
import { dequal } from 'dequal';
import type { RootState } from '../index';

// Performance monitoring state
interface PerformanceState {
  metrics: PerformanceMetrics;
  optimization: OptimizationSettings;
  cache: StateCache;
  profiling: ProfilingData;
  alerts: PerformanceAlert[];
}

interface PerformanceMetrics {
  stateSize: number;
  actionCount: number;
  averageActionTime: number;
  slowActions: SlowAction[];
  memoryUsage: MemoryMetrics;
  renderCount: number;
  lastMeasurement: Date | null;
}

interface OptimizationSettings {
  enableMemoization: boolean;
  enableBatching: boolean;
  enableCompression: boolean;
  cacheSize: number;
  compressionThreshold: number;
  batchWindow: number; // milliseconds
  enableLazyLoading: boolean;
}

interface StateCache {
  entries: Record<string, CacheEntry>;
  hitCount: number;
  missCount: number;
  maxSize: number;
  ttl: number; // time to live in ms
}

interface CacheEntry {
  key: string;
  value: any;
  timestamp: Date;
  accessCount: number;
  size: number;
}

interface ProfilingData {
  isEnabled: boolean;
  session: ProfilingSession | null;
  history: ProfilingSession[];
}

interface ProfilingSession {
  id: string;
  startTime: Date;
  endTime?: Date;
  samples: PerformanceSample[];
  summary?: SessionSummary;
}

interface PerformanceSample {
  timestamp: Date;
  action: string;
  duration: number;
  stateSize: number;
  memoryDelta: number;
}

interface SessionSummary {
  totalActions: number;
  averageActionTime: number;
  maxActionTime: number;
  memoryGrowth: number;
  bottlenecks: string[];
}

interface SlowAction {
  type: string;
  averageTime: number;
  count: number;
  lastOccurrence: Date;
}

interface MemoryMetrics {
  heapUsed: number;
  heapTotal: number;
  external: number;
  timestamp: Date;
}

interface PerformanceAlert {
  id: string;
  type: 'slow_action' | 'memory_leak' | 'large_state' | 'cache_thrash';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  timestamp: Date;
  data: any;
  acknowledged: boolean;
}

const initialState: PerformanceState = {
  metrics: {
    stateSize: 0,
    actionCount: 0,
    averageActionTime: 0,
    slowActions: [],
    memoryUsage: {
      heapUsed: 0,
      heapTotal: 0,
      external: 0,
      timestamp: new Date(),
    },
    renderCount: 0,
    lastMeasurement: null,
  },
  optimization: {
    enableMemoization: true,
    enableBatching: true,
    enableCompression: true,
    cacheSize: 100,
    compressionThreshold: 1024 * 1024, // 1MB
    batchWindow: 16, // One frame at 60fps
    enableLazyLoading: true,
  },
  cache: {
    entries: {},
    hitCount: 0,
    missCount: 0,
    maxSize: 100,
    ttl: 300000, // 5 minutes
  },
  profiling: {
    isEnabled: false,
    session: null,
    history: [],
  },
  alerts: [],
};

const performanceSlice = createSlice({
  name: 'performance',
  initialState,
  reducers: {
    // Metrics tracking
    updateMetrics: (state, action: PayloadAction<{
      stateSize?: number;
      actionTime?: number;
      actionType?: string;
      memoryUsage?: MemoryMetrics;
    }>) => {
      const { stateSize, actionTime, actionType, memoryUsage } = action.payload;

      if (stateSize !== undefined) {
        state.metrics.stateSize = stateSize;
      }

      if (actionTime !== undefined && actionType) {
        state.metrics.actionCount++;

        // Update average action time
        const totalTime = state.metrics.averageActionTime * (state.metrics.actionCount - 1) + actionTime;
        state.metrics.averageActionTime = totalTime / state.metrics.actionCount;

        // Track slow actions
        updateSlowActions(state, actionType, actionTime);

        // Check for performance alerts
        checkPerformanceAlerts(state, actionType, actionTime);
      }

      if (memoryUsage) {
        state.metrics.memoryUsage = memoryUsage;
      }

      state.metrics.lastMeasurement = new Date();
    },

    // Optimization settings
    updateOptimizationSettings: (state, action: PayloadAction<Partial<OptimizationSettings>>) => {
      Object.assign(state.optimization, action.payload);
    },

    // Cache management
    setCacheEntry: (state, action: PayloadAction<{
      key: string;
      value: any;
      size?: number;
    }>) => {
      const { key, value, size = JSON.stringify(value).length } = action.payload;

      // Remove old entry if exists
      if (state.cache.entries[key]) {
        delete state.cache.entries[key];
      }

      // Add new entry
      state.cache.entries[key] = {
        key,
        value,
        timestamp: new Date(),
        accessCount: 1,
        size,
      };

      // Cleanup cache if needed
      cleanupCache(state);
    },

    getCacheEntry: (state, action: PayloadAction<string>) => {
      const key = action.payload;
      const entry = state.cache.entries[key];

      if (entry) {
        // Check TTL
        const age = Date.now() - entry.timestamp.getTime();
        if (age > state.cache.ttl) {
          delete state.cache.entries[key];
          state.cache.missCount++;
        } else {
          entry.accessCount++;
          state.cache.hitCount++;
        }
      } else {
        state.cache.missCount++;
      }
    },

    clearCache: (state) => {
      state.cache.entries = {};
      state.cache.hitCount = 0;
      state.cache.missCount = 0;
    },

    // Profiling
    startProfiling: (state, action: PayloadAction<{ sessionId?: string }>) => {
      const sessionId = action.payload.sessionId || `session_${Date.now()}`;

      state.profiling.session = {
        id: sessionId,
        startTime: new Date(),
        samples: [],
      };
      state.profiling.isEnabled = true;
    },

    stopProfiling: (state) => {
      if (state.profiling.session) {
        state.profiling.session.endTime = new Date();
        state.profiling.session.summary = generateSessionSummary(state.profiling.session);

        // Move to history
        state.profiling.history.push(state.profiling.session);
        state.profiling.session = null;

        // Keep only recent history
        if (state.profiling.history.length > 10) {
          state.profiling.history = state.profiling.history.slice(-5);
        }
      }
      state.profiling.isEnabled = false;
    },

    addProfilingSample: (state, action: PayloadAction<Omit<PerformanceSample, 'timestamp'>>) => {
      if (state.profiling.session) {
        state.profiling.session.samples.push({
          ...action.payload,
          timestamp: new Date(),
        });
      }
    },

    // Alerts
    addAlert: (state, action: PayloadAction<Omit<PerformanceAlert, 'id' | 'timestamp' | 'acknowledged'>>) => {
      const alert: PerformanceAlert = {
        ...action.payload,
        id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        acknowledged: false,
      };

      state.alerts.push(alert);

      // Keep only recent alerts
      if (state.alerts.length > 50) {
        state.alerts = state.alerts.slice(-25);
      }
    },

    acknowledgeAlert: (state, action: PayloadAction<string>) => {
      const alert = state.alerts.find(a => a.id === action.payload);
      if (alert) {
        alert.acknowledged = true;
      }
    },

    clearAcknowledgedAlerts: (state) => {
      state.alerts = state.alerts.filter(alert => !alert.acknowledged);
    },

    // Render tracking
    incrementRenderCount: (state) => {
      state.metrics.renderCount++;
    },

    resetMetrics: (state) => {
      state.metrics = {
        ...initialState.metrics,
        lastMeasurement: new Date(),
      };
    },
  },
});

// Performance monitoring middleware
export const performanceMonitoringMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const startTime = performance.now();
    const prevState = api.getState();

    const result = next(action);

    const endTime = performance.now();
    const newState = api.getState();
    const actionTime = endTime - startTime;

    // Skip performance actions to prevent infinite loops
    if (!action.type.startsWith('performance/')) {
      const stateSize = JSON.stringify(newState).length;

      // Update metrics
      api.dispatch(performanceSlice.actions.updateMetrics({
        stateSize,
        actionTime,
        actionType: action.type,
      }));

      // Add profiling sample if enabled
      if (newState.performance?.profiling?.isEnabled) {
        const memoryDelta = getMemoryDelta(prevState, newState);
        api.dispatch(performanceSlice.actions.addProfilingSample({
          action: action.type,
          duration: actionTime,
          stateSize,
          memoryDelta,
        }));
      }
    }

    return result;
  };

// Memoization middleware
export const memoizationMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const state = api.getState();

    if (!state.performance?.optimization?.enableMemoization) {
      return next(action);
    }

    // Check cache for expensive operations
    const cacheKey = generateCacheKey(action);
    api.dispatch(performanceSlice.actions.getCacheEntry(cacheKey));

    const cachedResult = state.performance?.cache?.entries[cacheKey];
    if (cachedResult && shouldUseCached(action, cachedResult)) {
      console.log(`Cache hit for action: ${action.type}`);
      return cachedResult.value;
    }

    const result = next(action);

    // Cache result for future use
    if (shouldCache(action)) {
      api.dispatch(performanceSlice.actions.setCacheEntry({
        key: cacheKey,
        value: result,
      }));
    }

    return result;
  };

// Batching middleware
export const batchingMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) => {
    let batchQueue: AnyAction[] = [];
    let batchTimeout: NodeJS.Timeout | null = null;

    const flushBatch = () => {
      if (batchQueue.length === 0) return;

      const batch = [...batchQueue];
      batchQueue = [];

      // Execute all actions in the batch
      batch.forEach(action => next(action));
    };

    return (next: Dispatch<AnyAction>) =>
    (action: AnyAction) => {
      const state = api.getState();

      if (!state.performance?.optimization?.enableBatching || !shouldBatch(action)) {
        return next(action);
      }

      // Add to batch queue
      batchQueue.push(action);

      // Set up batch timeout
      if (batchTimeout) {
        clearTimeout(batchTimeout);
      }

      batchTimeout = setTimeout(() => {
        flushBatch();
        batchTimeout = null;
      }, state.performance.optimization.batchWindow);

      // Return a promise that resolves when the batch is processed
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve(undefined);
        }, state.performance.optimization.batchWindow + 1);
      });
    };
  };

// Helper functions
function updateSlowActions(state: PerformanceState, actionType: string, actionTime: number): void {
  const slowActionIndex = state.metrics.slowActions.findIndex(sa => sa.type === actionType);

  if (slowActionIndex >= 0) {
    const slowAction = state.metrics.slowActions[slowActionIndex];
    slowAction.averageTime = (slowAction.averageTime * slowAction.count + actionTime) / (slowAction.count + 1);
    slowAction.count++;
    slowAction.lastOccurrence = new Date();
  } else if (actionTime > 50) { // Only track actions that take more than 50ms
    state.metrics.slowActions.push({
      type: actionType,
      averageTime: actionTime,
      count: 1,
      lastOccurrence: new Date(),
    });
  }

  // Keep only the slowest actions
  state.metrics.slowActions.sort((a, b) => b.averageTime - a.averageTime);
  state.metrics.slowActions = state.metrics.slowActions.slice(0, 20);
}

function checkPerformanceAlerts(state: PerformanceState, actionType: string, actionTime: number): void {
  // Slow action alert
  if (actionTime > 100) {
    state.alerts.push({
      id: `alert_slow_${Date.now()}`,
      type: 'slow_action',
      severity: actionTime > 500 ? 'high' : 'medium',
      message: `Slow action detected: ${actionType} took ${actionTime.toFixed(2)}ms`,
      timestamp: new Date(),
      data: { actionType, actionTime },
      acknowledged: false,
    });
  }

  // Large state alert
  if (state.metrics.stateSize > 5 * 1024 * 1024) { // 5MB
    state.alerts.push({
      id: `alert_large_state_${Date.now()}`,
      type: 'large_state',
      severity: 'medium',
      message: `Large state detected: ${(state.metrics.stateSize / 1024 / 1024).toFixed(2)}MB`,
      timestamp: new Date(),
      data: { stateSize: state.metrics.stateSize },
      acknowledged: false,
    });
  }
}

function cleanupCache(state: PerformanceState): void {
  const entries = Object.values(state.cache.entries);

  // Remove expired entries
  const now = Date.now();
  entries.forEach(entry => {
    if (now - entry.timestamp.getTime() > state.cache.ttl) {
      delete state.cache.entries[entry.key];
    }
  });

  // Remove least recently used entries if over limit
  const remainingEntries = Object.values(state.cache.entries);
  if (remainingEntries.length > state.cache.maxSize) {
    const sortedEntries = remainingEntries.sort((a, b) => a.accessCount - b.accessCount);
    const toRemove = sortedEntries.slice(0, remainingEntries.length - state.cache.maxSize);

    toRemove.forEach(entry => {
      delete state.cache.entries[entry.key];
    });
  }
}

function generateCacheKey(action: AnyAction): string {
  return `${action.type}_${JSON.stringify(action.payload || {})}`;
}

function shouldUseCached(action: AnyAction, cachedEntry: CacheEntry): boolean {
  const age = Date.now() - cachedEntry.timestamp.getTime();
  return age < 30000; // Use cached result if less than 30 seconds old
}

function shouldCache(action: AnyAction): boolean {
  const cacheableActions = [
    'geometry/generate',
    'boxParams/validate',
    'projects/calculate',
  ];

  return cacheableActions.some(type => action.type.includes(type));
}

function shouldBatch(action: AnyAction): boolean {
  const batchableActions = [
    'ui/update',
    'boxParams/updateDimension',
    'geometry/updateParameter',
  ];

  return batchableActions.some(type => action.type.includes(type));
}

function generateSessionSummary(session: ProfilingSession): SessionSummary {
  const { samples } = session;

  if (samples.length === 0) {
    return {
      totalActions: 0,
      averageActionTime: 0,
      maxActionTime: 0,
      memoryGrowth: 0,
      bottlenecks: [],
    };
  }

  const totalActions = samples.length;
  const averageActionTime = samples.reduce((sum, s) => sum + s.duration, 0) / totalActions;
  const maxActionTime = Math.max(...samples.map(s => s.duration));
  const memoryGrowth = samples[samples.length - 1].memoryDelta - samples[0].memoryDelta;

  // Identify bottlenecks (actions that take more than 2x average time)
  const slowThreshold = averageActionTime * 2;
  const bottlenecks = samples
    .filter(s => s.duration > slowThreshold)
    .map(s => s.action)
    .filter((action, index, array) => array.indexOf(action) === index); // Unique actions

  return {
    totalActions,
    averageActionTime,
    maxActionTime,
    memoryGrowth,
    bottlenecks,
  };
}

function getMemoryDelta(prevState: RootState, newState: RootState): number {
  const prevSize = JSON.stringify(prevState).length;
  const newSize = JSON.stringify(newState).length;
  return newSize - prevSize;
}

// Memory monitoring utilities
export const measureMemoryUsage = (): MemoryMetrics => {
  if (typeof window !== 'undefined' && 'performance' in window && 'memory' in window.performance) {
    const memory = (window.performance as any).memory;
    return {
      heapUsed: memory.usedJSHeapSize || 0,
      heapTotal: memory.totalJSHeapSize || 0,
      external: memory.externalHeapSize || 0,
      timestamp: new Date(),
    };
  }

  return {
    heapUsed: 0,
    heapTotal: 0,
    external: 0,
    timestamp: new Date(),
  };
};

// Performance optimization utilities
export const optimizeState = (state: any): any => {
  // Remove null/undefined values
  const cleaned = JSON.parse(JSON.stringify(state, (key, value) => {
    if (value === null || value === undefined) {
      return undefined;
    }
    return value;
  }));

  return cleaned;
};

export const compressLargeData = (data: any, threshold: number = 1024 * 1024): any => {
  const size = JSON.stringify(data).length;

  if (size > threshold) {
    // Implement compression logic here
    // For now, just return a compressed marker
    return {
      __compressed: true,
      originalSize: size,
      data: data, // In reality, you'd compress this
      compressedAt: new Date().toISOString(),
    };
  }

  return data;
};

// Export actions and reducer
export const performanceActions = performanceSlice.actions;
export const performanceReducer = performanceSlice.reducer;

// Selectors
export const selectPerformanceMetrics = (state: { performance: PerformanceState }) =>
  state.performance.metrics;

export const selectPerformanceAlerts = (state: { performance: PerformanceState }) =>
  state.performance.alerts.filter(alert => !alert.acknowledged);

export const selectCacheStats = (state: { performance: PerformanceState }) => {
  const { cache } = state.performance;
  const hitRate = cache.hitCount + cache.missCount > 0
    ? (cache.hitCount / (cache.hitCount + cache.missCount)) * 100
    : 0;

  return {
    hitRate,
    hitCount: cache.hitCount,
    missCount: cache.missCount,
    entryCount: Object.keys(cache.entries).length,
    maxSize: cache.maxSize,
  };
};

export const selectProfilingSummary = (state: { performance: PerformanceState }) => {
  const { profiling } = state.performance;

  return {
    isEnabled: profiling.isEnabled,
    currentSession: profiling.session,
    recentSessions: profiling.history.slice(-3),
    averageSessionDuration: profiling.history.length > 0
      ? profiling.history.reduce((sum, session) => {
          const duration = session.endTime
            ? session.endTime.getTime() - session.startTime.getTime()
            : 0;
          return sum + duration;
        }, 0) / profiling.history.length
      : 0,
  };
};

export const selectOptimizationOpportunities = (state: { performance: PerformanceState }) => {
  const { metrics, cache, alerts } = state.performance;
  const opportunities: string[] = [];

  // Check for optimization opportunities
  if (metrics.slowActions.length > 5) {
    opportunities.push('Consider optimizing slow actions');
  }

  if (selectCacheStats({ performance: state.performance }).hitRate < 50) {
    opportunities.push('Cache hit rate is low, review caching strategy');
  }

  if (metrics.stateSize > 2 * 1024 * 1024) {
    opportunities.push('State size is large, consider data normalization');
  }

  if (alerts.filter(a => !a.acknowledged).length > 10) {
    opportunities.push('Many unacknowledged performance alerts');
  }

  return opportunities;
};