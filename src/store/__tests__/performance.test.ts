/**
 * Comprehensive tests for performance optimization system
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import {
  performanceReducer,
  performanceActions,
  performanceMonitoringMiddleware,
  memoizationMiddleware,
  batchingMiddleware,
  selectPerformanceMetrics,
  selectPerformanceAlerts,
  selectCacheStats,
  selectProfilingSummary,
  selectOptimizationOpportunities,
  measureMemoryUsage,
  optimizeState,
  compressLargeData,
} from '../performance';

// Mock performance API
Object.defineProperty(window, 'performance', {
  value: {
    now: vi.fn(() => 123.456),
    mark: vi.fn(),
    memory: {
      usedJSHeapSize: 1024 * 1024 * 5, // 5MB
      totalJSHeapSize: 1024 * 1024 * 10, // 10MB
      externalHeapSize: 1024 * 1024 * 2, // 2MB
    },
  },
  writable: true,
});

describe('Performance Monitoring System', () => {
  let store: ReturnType<typeof configureStore>;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        performance: performanceReducer,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(performanceMonitoringMiddleware),
    });
  });

  describe('Metrics Tracking', () => {
    it('should update metrics correctly', () => {
      const memoryUsage = {
        heapUsed: 1024 * 1024 * 5,
        heapTotal: 1024 * 1024 * 10,
        external: 1024 * 1024 * 2,
        timestamp: new Date(),
      };

      store.dispatch(performanceActions.updateMetrics({
        stateSize: 1024 * 100, // 100KB
        actionTime: 25.5,
        actionType: 'boxParams/update',
        memoryUsage,
      }));

      const state = store.getState().performance;
      expect(state.metrics.stateSize).toBe(1024 * 100);
      expect(state.metrics.actionCount).toBe(1);
      expect(state.metrics.averageActionTime).toBe(25.5);
      expect(state.metrics.memoryUsage).toEqual(memoryUsage);
      expect(state.metrics.lastMeasurement).toBeDefined();
    });

    it('should calculate average action time correctly', () => {
      store.dispatch(performanceActions.updateMetrics({
        actionTime: 10,
        actionType: 'action1',
      }));

      store.dispatch(performanceActions.updateMetrics({
        actionTime: 20,
        actionType: 'action2',
      }));

      store.dispatch(performanceActions.updateMetrics({
        actionTime: 30,
        actionType: 'action3',
      }));

      const state = store.getState().performance;
      expect(state.metrics.actionCount).toBe(3);
      expect(state.metrics.averageActionTime).toBe(20); // (10 + 20 + 30) / 3
    });

    it('should track slow actions correctly', () => {
      // Add a slow action
      store.dispatch(performanceActions.updateMetrics({
        actionTime: 75, // Slow action
        actionType: 'geometry/generate',
      }));

      // Add another occurrence of the same slow action
      store.dispatch(performanceActions.updateMetrics({
        actionTime: 85,
        actionType: 'geometry/generate',
      }));

      const state = store.getState().performance;
      expect(state.metrics.slowActions).toHaveLength(1);
      expect(state.metrics.slowActions[0].type).toBe('geometry/generate');
      expect(state.metrics.slowActions[0].count).toBe(2);
      expect(state.metrics.slowActions[0].averageTime).toBe(80); // (75 + 85) / 2
    });

    it('should limit slow actions tracking', () => {
      // Add more than 20 different slow actions
      for (let i = 0; i < 25; i++) {
        store.dispatch(performanceActions.updateMetrics({
          actionTime: 60 + i, // All slow actions
          actionType: `slow_action_${i}`,
        }));
      }

      const state = store.getState().performance;
      expect(state.metrics.slowActions.length).toBeLessThanOrEqual(20);

      // Should keep the slowest actions
      const slowestAction = state.metrics.slowActions[0];
      expect(slowestAction.averageTime).toBeGreaterThan(80);
    });

    it('should generate performance alerts', () => {
      // Generate slow action alert
      store.dispatch(performanceActions.updateMetrics({
        actionTime: 150, // Very slow action
        actionType: 'slow_action',
      }));

      // Generate large state alert
      store.dispatch(performanceActions.updateMetrics({
        stateSize: 6 * 1024 * 1024, // 6MB - larger than 5MB threshold
      }));

      const state = store.getState().performance;
      expect(state.alerts.length).toBeGreaterThan(0);

      const slowActionAlert = state.alerts.find(a => a.type === 'slow_action');
      const largeStateAlert = state.alerts.find(a => a.type === 'large_state');

      expect(slowActionAlert).toBeDefined();
      expect(largeStateAlert).toBeDefined();
    });
  });

  describe('Optimization Settings', () => {
    it('should update optimization settings correctly', () => {
      store.dispatch(performanceActions.updateOptimizationSettings({
        enableMemoization: false,
        enableBatching: false,
        cacheSize: 200,
        compressionThreshold: 2 * 1024 * 1024,
      }));

      const state = store.getState().performance;
      expect(state.optimization.enableMemoization).toBe(false);
      expect(state.optimization.enableBatching).toBe(false);
      expect(state.optimization.cacheSize).toBe(200);
      expect(state.optimization.compressionThreshold).toBe(2 * 1024 * 1024);
    });
  });

  describe('Cache Management', () => {
    it('should set cache entries correctly', () => {
      store.dispatch(performanceActions.setCacheEntry({
        key: 'test_key',
        value: { data: 'test_data' },
        size: 100,
      }));

      const state = store.getState().performance;
      expect(state.cache.entries.test_key).toBeDefined();
      expect(state.cache.entries.test_key.value).toEqual({ data: 'test_data' });
      expect(state.cache.entries.test_key.size).toBe(100);
      expect(state.cache.entries.test_key.accessCount).toBe(1);
    });

    it('should track cache hits and misses', () => {
      // Set a cache entry
      store.dispatch(performanceActions.setCacheEntry({
        key: 'test_key',
        value: { data: 'test_data' },
      }));

      // Access existing entry (hit)
      store.dispatch(performanceActions.getCacheEntry('test_key'));

      // Access non-existing entry (miss)
      store.dispatch(performanceActions.getCacheEntry('non_existing_key'));

      const state = store.getState().performance;
      expect(state.cache.hitCount).toBe(1);
      expect(state.cache.missCount).toBe(1);
    });

    it('should handle cache TTL correctly', () => {
      const oldTimestamp = new Date(Date.now() - 400000); // 400 seconds ago

      // Manually set an old cache entry
      store.dispatch(performanceActions.setCacheEntry({
        key: 'old_key',
        value: { data: 'old_data' },
      }));

      // Manually modify timestamp to simulate old entry
      const state = store.getState().performance;
      state.cache.entries.old_key.timestamp = oldTimestamp;

      // Try to access the old entry
      store.dispatch(performanceActions.getCacheEntry('old_key'));

      const finalState = store.getState().performance;
      expect(finalState.cache.entries.old_key).toBeUndefined();
      expect(finalState.cache.missCount).toBe(1);
    });

    it('should clear cache correctly', () => {
      store.dispatch(performanceActions.setCacheEntry({
        key: 'test_key1',
        value: { data: 'data1' },
      }));

      store.dispatch(performanceActions.setCacheEntry({
        key: 'test_key2',
        value: { data: 'data2' },
      }));

      store.dispatch(performanceActions.clearCache());

      const state = store.getState().performance;
      expect(Object.keys(state.cache.entries)).toHaveLength(0);
      expect(state.cache.hitCount).toBe(0);
      expect(state.cache.missCount).toBe(0);
    });
  });

  describe('Profiling System', () => {
    it('should start profiling session correctly', () => {
      store.dispatch(performanceActions.startProfiling({
        sessionId: 'test_session',
      }));

      const state = store.getState().performance;
      expect(state.profiling.isEnabled).toBe(true);
      expect(state.profiling.session).toBeDefined();
      expect(state.profiling.session?.id).toBe('test_session');
    });

    it('should add profiling samples correctly', () => {
      store.dispatch(performanceActions.startProfiling({
        sessionId: 'test_session',
      }));

      store.dispatch(performanceActions.addProfilingSample({
        action: 'test_action',
        duration: 25.5,
        stateSize: 1024,
        memoryDelta: 512,
      }));

      const state = store.getState().performance;
      expect(state.profiling.session?.samples).toHaveLength(1);
      expect(state.profiling.session?.samples[0].action).toBe('test_action');
      expect(state.profiling.session?.samples[0].duration).toBe(25.5);
    });

    it('should stop profiling and generate summary correctly', () => {
      store.dispatch(performanceActions.startProfiling({
        sessionId: 'test_session',
      }));

      // Add multiple samples
      store.dispatch(performanceActions.addProfilingSample({
        action: 'action1',
        duration: 20,
        stateSize: 1024,
        memoryDelta: 100,
      }));

      store.dispatch(performanceActions.addProfilingSample({
        action: 'action2',
        duration: 30,
        stateSize: 1024,
        memoryDelta: 200,
      }));

      store.dispatch(performanceActions.addProfilingSample({
        action: 'action3',
        duration: 50,
        stateSize: 1024,
        memoryDelta: 300,
      }));

      store.dispatch(performanceActions.stopProfiling());

      const state = store.getState().performance;
      expect(state.profiling.isEnabled).toBe(false);
      expect(state.profiling.session).toBeNull();
      expect(state.profiling.history).toHaveLength(1);

      const session = state.profiling.history[0];
      expect(session.summary).toBeDefined();
      expect(session.summary?.totalActions).toBe(3);
      expect(session.summary?.averageActionTime).toBeCloseTo(33.33, 1); // (20+30+50)/3
      expect(session.summary?.maxActionTime).toBe(50);
      expect(session.summary?.memoryGrowth).toBe(200); // 300 - 100
    });

    it('should limit profiling history', () => {
      // Create more than 10 profiling sessions
      for (let i = 0; i < 12; i++) {
        store.dispatch(performanceActions.startProfiling({
          sessionId: `session_${i}`,
        }));
        store.dispatch(performanceActions.stopProfiling());
      }

      const state = store.getState().performance;
      expect(state.profiling.history.length).toBeLessThanOrEqual(5);
    });
  });

  describe('Alert Management', () => {
    it('should add alerts correctly', () => {
      store.dispatch(performanceActions.addAlert({
        type: 'slow_action',
        severity: 'high',
        message: 'Action took too long',
        data: { actionType: 'test_action', duration: 150 },
      }));

      const state = store.getState().performance;
      expect(state.alerts).toHaveLength(1);
      expect(state.alerts[0].type).toBe('slow_action');
      expect(state.alerts[0].severity).toBe('high');
      expect(state.alerts[0].acknowledged).toBe(false);
    });

    it('should acknowledge alerts correctly', () => {
      store.dispatch(performanceActions.addAlert({
        type: 'slow_action',
        severity: 'high',
        message: 'Action took too long',
        data: {},
      }));

      const state = store.getState().performance;
      const alertId = state.alerts[0].id;

      store.dispatch(performanceActions.acknowledgeAlert(alertId));

      const updatedState = store.getState().performance;
      expect(updatedState.alerts[0].acknowledged).toBe(true);
    });

    it('should clear acknowledged alerts correctly', () => {
      // Add multiple alerts
      store.dispatch(performanceActions.addAlert({
        type: 'slow_action',
        severity: 'high',
        message: 'Alert 1',
        data: {},
      }));

      store.dispatch(performanceActions.addAlert({
        type: 'memory_leak',
        severity: 'medium',
        message: 'Alert 2',
        data: {},
      }));

      // Acknowledge first alert
      const state = store.getState().performance;
      const firstAlertId = state.alerts[0].id;
      store.dispatch(performanceActions.acknowledgeAlert(firstAlertId));

      // Clear acknowledged alerts
      store.dispatch(performanceActions.clearAcknowledgedAlerts());

      const finalState = store.getState().performance;
      expect(finalState.alerts).toHaveLength(1);
      expect(finalState.alerts[0].acknowledged).toBe(false);
    });

    it('should limit alert history', () => {
      // Add more than 50 alerts
      for (let i = 0; i < 55; i++) {
        store.dispatch(performanceActions.addAlert({
          type: 'slow_action',
          severity: 'low',
          message: `Alert ${i}`,
          data: {},
        }));
      }

      const state = store.getState().performance;
      expect(state.alerts.length).toBeLessThanOrEqual(25);
    });
  });

  describe('Render Tracking', () => {
    it('should increment render count correctly', () => {
      store.dispatch(performanceActions.incrementRenderCount());
      store.dispatch(performanceActions.incrementRenderCount());
      store.dispatch(performanceActions.incrementRenderCount());

      const state = store.getState().performance;
      expect(state.metrics.renderCount).toBe(3);
    });
  });

  describe('Metrics Reset', () => {
    it('should reset metrics correctly', () => {
      // Set some metrics
      store.dispatch(performanceActions.updateMetrics({
        stateSize: 1024,
        actionTime: 25,
        actionType: 'test_action',
      }));

      store.dispatch(performanceActions.incrementRenderCount());

      // Reset metrics
      store.dispatch(performanceActions.resetMetrics());

      const state = store.getState().performance;
      expect(state.metrics.stateSize).toBe(0);
      expect(state.metrics.actionCount).toBe(0);
      expect(state.metrics.averageActionTime).toBe(0);
      expect(state.metrics.renderCount).toBe(0);
      expect(state.metrics.slowActions).toHaveLength(0);
      expect(state.metrics.lastMeasurement).toBeDefined();
    });
  });
});

describe('Performance Selectors', () => {
  const createPerformanceState = () => ({
    performance: {
      metrics: {
        stateSize: 1024 * 500, // 500KB
        actionCount: 100,
        averageActionTime: 25.5,
        slowActions: [
          { type: 'slow_action_1', averageTime: 75, count: 5, lastOccurrence: new Date() },
          { type: 'slow_action_2', averageTime: 65, count: 3, lastOccurrence: new Date() },
        ],
        memoryUsage: {
          heapUsed: 1024 * 1024 * 5,
          heapTotal: 1024 * 1024 * 10,
          external: 1024 * 1024 * 2,
          timestamp: new Date(),
        },
        renderCount: 50,
        lastMeasurement: new Date(),
      },
      cache: {
        entries: {
          key1: { key: 'key1', value: 'data1', timestamp: new Date(), accessCount: 5, size: 100 },
          key2: { key: 'key2', value: 'data2', timestamp: new Date(), accessCount: 3, size: 200 },
        },
        hitCount: 15,
        missCount: 5,
        maxSize: 100,
        ttl: 300000,
      },
      alerts: [
        { id: '1', type: 'slow_action', severity: 'high', message: 'Alert 1', timestamp: new Date(), data: {}, acknowledged: false },
        { id: '2', type: 'memory_leak', severity: 'medium', message: 'Alert 2', timestamp: new Date(), data: {}, acknowledged: true },
        { id: '3', type: 'large_state', severity: 'low', message: 'Alert 3', timestamp: new Date(), data: {}, acknowledged: false },
      ],
      profiling: {
        isEnabled: false,
        session: null,
        history: [
          {
            id: 'session_1',
            startTime: new Date(Date.now() - 60000),
            endTime: new Date(),
            samples: [],
            summary: {
              totalActions: 10,
              averageActionTime: 20,
              maxActionTime: 50,
              memoryGrowth: 1024,
              recommendations: ['Optimize slow actions'],
            },
          },
        ],
      },
    },
  });

  it('should select performance metrics correctly', () => {
    const state = createPerformanceState();
    const metrics = selectPerformanceMetrics(state);

    expect(metrics.stateSize).toBe(1024 * 500);
    expect(metrics.actionCount).toBe(100);
    expect(metrics.averageActionTime).toBe(25.5);
    expect(metrics.slowActions).toHaveLength(2);
  });

  it('should select unacknowledged alerts correctly', () => {
    const state = createPerformanceState();
    const alerts = selectPerformanceAlerts(state);

    expect(alerts).toHaveLength(2); // Only unacknowledged alerts
    expect(alerts.every(alert => !alert.acknowledged)).toBe(true);
  });

  it('should select cache stats correctly', () => {
    const state = createPerformanceState();
    const cacheStats = selectCacheStats(state);

    expect(cacheStats.hitRate).toBe(75); // 15/(15+5) * 100
    expect(cacheStats.hitCount).toBe(15);
    expect(cacheStats.missCount).toBe(5);
    expect(cacheStats.entryCount).toBe(2);
    expect(cacheStats.maxSize).toBe(100);
  });

  it('should select profiling summary correctly', () => {
    const state = createPerformanceState();
    const summary = selectProfilingSummary(state);

    expect(summary.isEnabled).toBe(false);
    expect(summary.currentSession).toBeNull();
    expect(summary.recentSessions).toHaveLength(1);
    expect(summary.averageSessionDuration).toBeGreaterThan(0);
  });

  it('should select optimization opportunities correctly', () => {
    const state = createPerformanceState();
    const opportunities = selectOptimizationOpportunities(state);

    expect(opportunities).toContain('Cache hit rate is low, review caching strategy');
    expect(opportunities).toContain('Many unacknowledged performance alerts');
  });
});

describe('Performance Utilities', () => {
  describe('Memory Measurement', () => {
    it('should measure memory usage when available', () => {
      const memoryUsage = measureMemoryUsage();

      expect(memoryUsage.heapUsed).toBe(1024 * 1024 * 5);
      expect(memoryUsage.heapTotal).toBe(1024 * 1024 * 10);
      expect(memoryUsage.external).toBe(1024 * 1024 * 2);
      expect(memoryUsage.timestamp).toBeInstanceOf(Date);
    });
  });

  describe('State Optimization', () => {
    it('should remove null and undefined values', () => {
      const state = {
        validProp: 'value',
        nullProp: null,
        undefinedProp: undefined,
        nestedObject: {
          validNested: 'nested_value',
          nullNested: null,
        },
      };

      const optimized = optimizeState(state);

      expect(optimized.validProp).toBe('value');
      expect(optimized.nullProp).toBeUndefined();
      expect(optimized.undefinedProp).toBeUndefined();
      expect(optimized.nestedObject.validNested).toBe('nested_value');
      expect(optimized.nestedObject.nullNested).toBeUndefined();
    });
  });

  describe('Data Compression', () => {
    it('should compress large data correctly', () => {
      const largeData = {
        data: 'x'.repeat(2 * 1024 * 1024), // 2MB of data
      };

      const compressed = compressLargeData(largeData, 1024 * 1024); // 1MB threshold

      expect(compressed.__compressed).toBe(true);
      expect(compressed.originalSize).toBeGreaterThan(1024 * 1024);
      expect(compressed.compressedAt).toBeDefined();
    });

    it('should not compress small data', () => {
      const smallData = { data: 'small_data' };
      const result = compressLargeData(smallData);

      expect(result).toEqual(smallData);
      expect(result.__compressed).toBeUndefined();
    });
  });
});

describe('Middleware Integration', () => {
  let store: ReturnType<typeof configureStore>;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        performance: performanceReducer,
        testSlice: (state = {}, action) => state,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(
          performanceMonitoringMiddleware,
          memoizationMiddleware,
          batchingMiddleware
        ),
    });
  });

  it('should monitor action performance', () => {
    store.dispatch({ type: 'testSlice/testAction', payload: 'test' });

    const state = store.getState().performance;
    expect(state.metrics.actionCount).toBe(1);
    expect(state.metrics.lastMeasurement).toBeDefined();
  });

  it('should handle non-performance actions', () => {
    // Dispatch performance action - should not increment action count
    store.dispatch(performanceActions.resetMetrics());

    const state = store.getState().performance;
    expect(state.metrics.actionCount).toBe(0);
  });
});