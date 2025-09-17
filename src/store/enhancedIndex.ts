import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { persistStore, persistReducer } from 'redux-persist';
import { combineReducers } from '@reduxjs/toolkit';

// API Services
import { claudeApiService } from './api/claudeApiService';

// Original Reducers
import boxParamsReducer from './slices/boxParamsSlice';
import geometryReducer from './slices/geometrySlice';
import uiReducer from './slices/uiSlice';
import usageReducer from './slices/usageSlice';
import projectsReducer from './slices/projectsSlice';

// Enhanced Reducers
import enhancedHistoryReducer from './slices/enhancedHistorySlice';

// New Advanced Features
import { validationReducer, syncReducer } from './validation';
import { performanceReducer } from './performance';
import { devToolsReducer } from './devtools';

// Middleware
import middlewareConfig from './middleware';
import { validationMiddleware, synchronizationMiddleware } from './validation';
import {
  performanceMonitoringMiddleware,
  memoizationMiddleware,
  batchingMiddleware
} from './performance';
import { devToolsMiddleware } from './devtools';

// Persistence Configuration
import persistConfig, {
  boxParamsPersistConfig,
  historyPersistConfig,
  projectsPersistConfig,
  uiPersistConfig,
  usagePersistConfig,
  initializeValidation,
  checkStorageHealth,
} from './persistence';

// Check storage health on startup
const storageHealth = checkStorageHealth();
if (!storageHealth.available) {
  console.warn('Local storage not available - persistence disabled');
}

// Root reducer combining all slices
const rootReducer = combineReducers({
  // Core application state
  boxParams: persistReducer(boxParamsPersistConfig, boxParamsReducer),
  geometry: geometryReducer,
  ui: persistReducer(uiPersistConfig, uiReducer),
  usage: persistReducer(usagePersistConfig, usageReducer),
  projects: persistReducer(projectsPersistConfig, projectsReducer),

  // Enhanced state management
  enhancedHistory: persistReducer(historyPersistConfig, enhancedHistoryReducer),
  validation: validationReducer,
  sync: syncReducer,
  performance: performanceReducer,

  // Development tools (not persisted)
  devTools: devToolsReducer,

  // API services
  [claudeApiService.reducerPath]: claudeApiService.reducer,
});

// Persist the root reducer
const persistedReducer = persistReducer(persistConfig, rootReducer);

// Configure store with enhanced middleware stack
export const enhancedStore = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) => {
    const middleware = getDefaultMiddleware({
      serializableCheck: {
        // Ignore redux-persist actions
        ignoredActions: [
          'persist/PERSIST',
          'persist/REHYDRATE',
          'persist/REGISTER',
          'persist/PURGE',
          'persist/FLUSH',
          'persist/PAUSE',
        ],
        // Ignore Date fields and other non-serializable data
        ignoredPaths: [
          // Original paths
          'boxParams.current.createdAt',
          'boxParams.current.updatedAt',
          'geometry.lastGenerated',
          'geometry.export.lastExported',
          'projects.current',
          'projects.library',
          'projects.lastAutoSave',

          // Enhanced history paths
          'enhancedHistory.entries',
          'enhancedHistory.lastAutoSave',
          'enhancedHistory.sessionStats.sessionStartTime',
          'enhancedHistory.actionLog',

          // Performance monitoring paths
          'performance.metrics.memoryUsage.timestamp',
          'performance.cache.entries',
          'performance.profiling.session',
          'performance.profiling.history',
          'performance.alerts',

          // DevTools paths
          'devTools.inspector.expandedPaths',
          'devTools.timeTravel.snapshots',
          'devTools.actionReplay.recordings',
          'devTools.stateSnapshot.snapshots',
          'devTools.performance.benchmarks',

          // Validation paths
          'validation.violations',
          'validation.validationHistory',

          // Sync paths
          'sync.syncConflicts',

          // Redux persist
          '_persist',
        ],
      },
      // Enable immutability and serializable checks in development
      immutableCheck: process.env.NODE_ENV === 'development',
    })
    .concat(
      // API middleware
      claudeApiService.middleware,

      // Core enhanced middleware
      validationMiddleware,
      synchronizationMiddleware,

      // Performance middleware
      performanceMonitoringMiddleware,
      memoizationMiddleware,
      batchingMiddleware,

      // Custom middleware
      middlewareConfig.validation,
      middlewareConfig.performance,
      middlewareConfig.sync,
    );

    // Add development-only middleware
    if (process.env.NODE_ENV === 'development') {
      middleware.concat(
        devToolsMiddleware,
        middlewareConfig.debug
      );
    }

    return middleware;
  },
  // Enable Redux DevTools Extension with enhanced features
  devTools: process.env.NODE_ENV === 'development' && {
    name: 'Epic Box Generator Enhanced',
    trace: true,
    traceLimit: 25,
    actionSanitizer: (action: any) => ({
      ...action,
      // Sanitize large payloads for better DevTools performance
      payload: action.payload && typeof action.payload === 'object' &&
               JSON.stringify(action.payload).length > 1000
        ? { ...action.payload, __sanitized: true }
        : action.payload,
    }),
    stateSanitizer: (state: any) => ({
      ...state,
      // Sanitize large state sections
      enhancedHistory: {
        ...state.enhancedHistory,
        entries: state.enhancedHistory?.entries?.length > 10
          ? [...state.enhancedHistory.entries.slice(-5), { __truncated: true }]
          : state.enhancedHistory?.entries,
      },
      performance: {
        ...state.performance,
        cache: { __summarized: true, entryCount: Object.keys(state.performance?.cache?.entries || {}).length },
      },
    }),
  },
  // Enhance store for better performance
  enhancers: [],
});

// Create persistor for persistence management
export const enhancedPersistor = persistStore(enhancedStore, {}, () => {
  console.log('🔄 Enhanced state rehydration complete');

  // Initialize validation rules after rehydration
  initializeValidation(enhancedStore.dispatch);

  // Start performance monitoring in development
  if (process.env.NODE_ENV === 'development') {
    enhancedStore.dispatch({ type: 'devTools/toggleDevTools' });
    enhancedStore.dispatch({ type: 'performance/updateOptimizationSettings', payload: { enableMemoization: true } });
  }
});

// Enable listener behavior for RTK Query
setupListeners(enhancedStore.dispatch);

// Type definitions
export type EnhancedRootState = ReturnType<typeof enhancedStore.getState>;
export type EnhancedAppDispatch = typeof enhancedStore.dispatch;

// Enhanced hooks with performance optimization
export { useAppDispatch, useAppSelector } from './hooks';

// Store utilities for external access
export const enhancedStoreUtils = {
  // Get current state size
  getStateSize: () => JSON.stringify(enhancedStore.getState()).length,

  // Export state for debugging
  exportState: () => {
    const state = enhancedStore.getState();
    return {
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      state,
    };
  },

  // Performance snapshot
  getPerformanceSnapshot: () => {
    const state = enhancedStore.getState();
    return {
      stateSize: JSON.stringify(state).length,
      cacheStats: state.performance?.cache,
      metrics: state.performance?.metrics,
      alerts: state.performance?.alerts?.filter(a => !a.acknowledged),
    };
  },

  // Validation summary
  getValidationSummary: () => {
    const state = enhancedStore.getState();
    return {
      violations: state.validation?.violations || [],
      isValidating: state.validation?.isValidating || false,
      lastValidation: state.validation?.lastValidation,
    };
  },
};

// Global store access for debugging (development only)
if (process.env.NODE_ENV === 'development') {
  (window as any).enhancedStore = enhancedStore;
  (window as any).enhancedStoreUtils = enhancedStoreUtils;

  // Auto-cleanup for development
  let cleanupInterval: NodeJS.Timeout;

  const startCleanup = () => {
    cleanupInterval = setInterval(() => {
      // Clean up old history entries
      const state = enhancedStore.getState();
      if (state.enhancedHistory?.entries?.length > 100) {
        enhancedStore.dispatch({ type: 'enhancedHistory/compressHistory' });
      }

      // Clean up performance data
      if (state.performance?.alerts?.length > 50) {
        enhancedStore.dispatch({ type: 'performance/clearAcknowledgedAlerts' });
      }

      // Clean up validation history
      if (state.validation?.validationHistory?.length > 100) {
        // This would need to be implemented in the validation slice
        console.log('Validation history cleanup needed');
      }
    }, 60000); // Every minute
  };

  startCleanup();

  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    if (cleanupInterval) {
      clearInterval(cleanupInterval);
    }
  });
}

// Export enhanced store instance as default
export default enhancedStore;