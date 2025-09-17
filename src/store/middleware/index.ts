/**
 * Enhanced Redux middleware for advanced state management
 */

import { Middleware, MiddlewareAPI, Dispatch, AnyAction } from '@reduxjs/toolkit';
import { RootState } from '../index';

// State validation middleware
export const validationMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    // Perform pre-action validation
    const state = api.getState();

    // Validate specific actions that affect critical state
    if (action.type.includes('boxParams') || action.type.includes('geometry')) {
      validateParameterConstraints(state, action);
    }

    const result = next(action);

    // Perform post-action validation
    const newState = api.getState();
    validateStateConsistency(newState);

    return result;
  };

// Performance monitoring middleware
export const performanceMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const start = performance.now();
    const result = next(action);
    const end = performance.now();

    const duration = end - start;

    // Log slow actions in development
    if (process.env.NODE_ENV === 'development' && duration > 10) {
      console.warn(`Slow action detected: ${action.type} took ${duration.toFixed(2)}ms`);
    }

    // Track performance metrics
    if (window.performance && window.performance.mark) {
      window.performance.mark(`redux-action-${action.type}-${Date.now()}`);
    }

    return result;
  };

// State synchronization middleware
export const syncMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const result = next(action);

    // Synchronize related state changes
    const newState = api.getState();

    // Auto-sync geometry when box parameters change
    if (action.type.includes('boxParams/update')) {
      api.dispatch({ type: 'geometry/invalidate' });
    }

    // Auto-save history entries for significant changes
    if (shouldAutoSave(action)) {
      scheduleAutoSave(api.dispatch, newState);
    }

    return result;
  };

// Debugging middleware for development
export const debugMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    if (process.env.NODE_ENV === 'development') {
      const prevState = api.getState();
      console.group(`Action: ${action.type}`);
      console.log('Previous State:', prevState);
      console.log('Action:', action);

      const result = next(action);

      const nextState = api.getState();
      console.log('Next State:', nextState);
      console.groupEnd();

      return result;
    }

    return next(action);
  };

// Utility functions
function validateParameterConstraints(state: RootState, action: AnyAction): void {
  // Validate dimension constraints
  if (action.type.includes('boxParams')) {
    const { payload } = action;
    if (payload && typeof payload === 'object') {
      validateDimensions(payload);
      validateMaterialConstraints(payload);
    }
  }
}

function validateStateConsistency(state: RootState): void {
  // Ensure geometry state is consistent with parameters
  if (state.boxParams && state.geometry) {
    const paramHash = generateParameterHash(state.boxParams);
    if (state.geometry.parameterHash && state.geometry.parameterHash !== paramHash) {
      console.warn('State inconsistency detected: geometry out of sync with parameters');
    }
  }
}

function validateDimensions(payload: any): void {
  if (payload.dimensions) {
    const { width, height, depth } = payload.dimensions;
    if (width <= 0 || height <= 0 || depth <= 0) {
      throw new Error('Dimensions must be positive values');
    }
    if (width > 1000 || height > 1000 || depth > 1000) {
      console.warn('Large dimensions detected - may affect performance');
    }
  }
}

function validateMaterialConstraints(payload: any): void {
  if (payload.material) {
    const { thickness } = payload.material;
    if (thickness <= 0) {
      throw new Error('Material thickness must be positive');
    }
    if (thickness > 50) {
      console.warn('Unusually thick material detected');
    }
  }
}

function generateParameterHash(params: any): string {
  return JSON.stringify(params);
}

function shouldAutoSave(action: AnyAction): boolean {
  const autoSaveActions = [
    'boxParams/update',
    'boxParams/setDimensions',
    'boxParams/setMaterial',
    'boxParams/setJointType',
    'geometry/generate',
    'projects/save'
  ];

  return autoSaveActions.some(type => action.type.includes(type));
}

let autoSaveTimeout: NodeJS.Timeout | null = null;

function scheduleAutoSave(dispatch: Dispatch, state: RootState): void {
  if (autoSaveTimeout) {
    clearTimeout(autoSaveTimeout);
  }

  autoSaveTimeout = setTimeout(() => {
    dispatch({ type: 'history/updateAutoSave' });
    // Trigger persistence save
    dispatch({ type: 'persist/trigger' });
  }, 30000); // 30 seconds delay
}

export default {
  validation: validationMiddleware,
  performance: performanceMiddleware,
  sync: syncMiddleware,
  debug: debugMiddleware,
};