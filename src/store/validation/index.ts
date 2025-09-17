/**
 * Real-time state validation and synchronization system
 */

import { createSlice, PayloadAction, Middleware, MiddlewareAPI, Dispatch, AnyAction } from '@reduxjs/toolkit';
import { dequal } from 'dequal';
import type { RootState } from '../index';
import type { BoxParams } from '@/types/boxParams';

// Validation rule interface
interface ValidationRule {
  id: string;
  name: string;
  description: string;
  severity: 'error' | 'warning' | 'info';
  validator: (state: RootState) => ValidationResult;
  dependencies: string[]; // State paths this rule depends on
  autoFix?: (state: RootState) => Partial<RootState>;
}

// Validation result
interface ValidationResult {
  isValid: boolean;
  message?: string;
  path?: string;
  suggestedFix?: any;
  metadata?: Record<string, any>;
}

// Validation state
interface ValidationState {
  rules: ValidationRule[];
  violations: ValidationViolation[];
  isValidating: boolean;
  lastValidation: Date | null;
  autoFixEnabled: boolean;
  validationHistory: ValidationHistoryEntry[];
  performance: {
    averageValidationTime: number;
    validationCount: number;
    slowRules: Array<{ ruleId: string; averageTime: number }>;
  };
}

interface ValidationViolation {
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  path: string;
  timestamp: Date;
  suggestedFix?: any;
  isAutoFixable: boolean;
}

interface ValidationHistoryEntry {
  timestamp: Date;
  triggerAction: string;
  violationsFound: number;
  duration: number;
  autoFixesApplied: number;
}

// Synchronization state for cross-slice coordination
interface SyncState {
  pendingSync: Record<string, any>;
  syncInProgress: boolean;
  lastSync: Date | null;
  syncConflicts: SyncConflict[];
  autoSync: boolean;
}

interface SyncConflict {
  id: string;
  source: string;
  target: string;
  conflictType: 'value_mismatch' | 'dependency_violation' | 'circular_dependency';
  details: any;
  timestamp: Date;
  resolved: boolean;
}

const initialValidationState: ValidationState = {
  rules: [],
  violations: [],
  isValidating: false,
  lastValidation: null,
  autoFixEnabled: true,
  validationHistory: [],
  performance: {
    averageValidationTime: 0,
    validationCount: 0,
    slowRules: [],
  },
};

const initialSyncState: SyncState = {
  pendingSync: {},
  syncInProgress: false,
  lastSync: null,
  syncConflicts: [],
  autoSync: true,
};

// Validation slice
const validationSlice = createSlice({
  name: 'validation',
  initialState: initialValidationState,
  reducers: {
    addValidationRule: (state, action: PayloadAction<ValidationRule>) => {
      const existingIndex = state.rules.findIndex(rule => rule.id === action.payload.id);
      if (existingIndex >= 0) {
        state.rules[existingIndex] = action.payload;
      } else {
        state.rules.push(action.payload);
      }
    },

    removeValidationRule: (state, action: PayloadAction<string>) => {
      state.rules = state.rules.filter(rule => rule.id !== action.payload);
      state.violations = state.violations.filter(violation => violation.ruleId !== action.payload);
    },

    setValidationResults: (state, action: PayloadAction<{
      violations: ValidationViolation[];
      duration: number;
      triggerAction: string;
    }>) => {
      const { violations, duration, triggerAction } = action.payload;

      state.violations = violations;
      state.lastValidation = new Date();

      // Update performance metrics
      state.performance.validationCount++;
      state.performance.averageValidationTime =
        (state.performance.averageValidationTime * (state.performance.validationCount - 1) + duration) /
        state.performance.validationCount;

      // Add to history
      state.validationHistory.push({
        timestamp: new Date(),
        triggerAction,
        violationsFound: violations.length,
        duration,
        autoFixesApplied: 0,
      });

      // Keep history manageable
      if (state.validationHistory.length > 100) {
        state.validationHistory = state.validationHistory.slice(-50);
      }
    },

    setValidating: (state, action: PayloadAction<boolean>) => {
      state.isValidating = action.payload;
    },

    toggleAutoFix: (state) => {
      state.autoFixEnabled = !state.autoFixEnabled;
    },

    clearViolations: (state) => {
      state.violations = [];
    },

    dismissViolation: (state, action: PayloadAction<string>) => {
      state.violations = state.violations.filter(v => v.ruleId !== action.payload);
    },

    updateRulePerformance: (state, action: PayloadAction<{
      ruleId: string;
      duration: number;
    }>) => {
      const { ruleId, duration } = action.payload;
      const existingIndex = state.performance.slowRules.findIndex(rule => rule.ruleId === ruleId);

      if (existingIndex >= 0) {
        const existing = state.performance.slowRules[existingIndex];
        existing.averageTime = (existing.averageTime + duration) / 2;
      } else if (duration > 10) { // Only track rules that take more than 10ms
        state.performance.slowRules.push({
          ruleId,
          averageTime: duration,
        });
      }

      // Keep only the slowest rules
      state.performance.slowRules.sort((a, b) => b.averageTime - a.averageTime);
      state.performance.slowRules = state.performance.slowRules.slice(0, 20);
    },
  },
});

// Synchronization slice
const syncSlice = createSlice({
  name: 'sync',
  initialState: initialSyncState,
  reducers: {
    addPendingSync: (state, action: PayloadAction<{ key: string; value: any }>) => {
      const { key, value } = action.payload;
      state.pendingSync[key] = value;
    },

    clearPendingSync: (state, action: PayloadAction<string>) => {
      delete state.pendingSync[action.payload];
    },

    setSyncInProgress: (state, action: PayloadAction<boolean>) => {
      state.syncInProgress = action.payload;
      if (!action.payload) {
        state.lastSync = new Date();
      }
    },

    addSyncConflict: (state, action: PayloadAction<Omit<SyncConflict, 'id' | 'timestamp' | 'resolved'>>) => {
      const conflict: SyncConflict = {
        ...action.payload,
        id: `conflict_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        resolved: false,
      };
      state.syncConflicts.push(conflict);
    },

    resolveSyncConflict: (state, action: PayloadAction<string>) => {
      const conflict = state.syncConflicts.find(c => c.id === action.payload);
      if (conflict) {
        conflict.resolved = true;
      }
    },

    clearResolvedConflicts: (state) => {
      state.syncConflicts = state.syncConflicts.filter(c => !c.resolved);
    },

    toggleAutoSync: (state) => {
      state.autoSync = !state.autoSync;
    },
  },
});

// Built-in validation rules
const createBuiltInRules = (): ValidationRule[] => [
  {
    id: 'positive_dimensions',
    name: 'Positive Dimensions',
    description: 'All dimensions must be positive values',
    severity: 'error',
    dependencies: ['boxParams.current.dimensions'],
    validator: (state: RootState) => {
      const dimensions = state.boxParams?.current?.dimensions;
      if (!dimensions) return { isValid: true };

      const { width, height, depth } = dimensions;
      const isValid = width > 0 && height > 0 && depth > 0;

      return {
        isValid,
        message: isValid ? undefined : 'All dimensions must be positive values',
        path: 'boxParams.current.dimensions',
        suggestedFix: isValid ? undefined : {
          width: Math.max(0.1, width || 10),
          height: Math.max(0.1, height || 10),
          depth: Math.max(0.1, depth || 10),
        },
      };
    },
    autoFix: (state) => ({
      boxParams: {
        ...state.boxParams,
        current: {
          ...state.boxParams.current,
          dimensions: {
            width: Math.max(0.1, state.boxParams.current.dimensions.width || 10),
            height: Math.max(0.1, state.boxParams.current.dimensions.height || 10),
            depth: Math.max(0.1, state.boxParams.current.dimensions.depth || 10),
          },
        },
      },
    }),
  },

  {
    id: 'material_thickness',
    name: 'Material Thickness',
    description: 'Material thickness must be positive and reasonable',
    severity: 'error',
    dependencies: ['boxParams.current.material.thickness'],
    validator: (state: RootState) => {
      const thickness = state.boxParams?.current?.material?.thickness;
      if (thickness === undefined) return { isValid: true };

      const isValid = thickness > 0 && thickness <= 50;

      return {
        isValid,
        message: isValid ? undefined : 'Material thickness must be between 0 and 50mm',
        path: 'boxParams.current.material.thickness',
        suggestedFix: isValid ? undefined : Math.max(0.1, Math.min(50, thickness)),
      };
    },
  },

  {
    id: 'joint_compatibility',
    name: 'Joint Material Compatibility',
    description: 'Joint type must be compatible with material thickness',
    severity: 'warning',
    dependencies: ['boxParams.current.jointType', 'boxParams.current.material.thickness'],
    validator: (state: RootState) => {
      const { jointType, material } = state.boxParams?.current || {};
      if (!jointType || !material?.thickness) return { isValid: true };

      // Example validation logic
      if (jointType === 'finger' && material.thickness > 20) {
        return {
          isValid: false,
          message: 'Finger joints may not work well with thick materials',
          path: 'boxParams.current.jointType',
        };
      }

      return { isValid: true };
    },
  },

  {
    id: 'geometry_sync',
    name: 'Geometry Synchronization',
    description: 'Geometry should be in sync with box parameters',
    severity: 'info',
    dependencies: ['boxParams.current', 'geometry.parameterHash'],
    validator: (state: RootState) => {
      const params = state.boxParams?.current;
      const geometryHash = state.geometry?.parameterHash;

      if (!params || !geometryHash) return { isValid: true };

      const currentHash = JSON.stringify(params);
      const isValid = currentHash === geometryHash;

      return {
        isValid,
        message: isValid ? undefined : 'Geometry is out of sync with current parameters',
        path: 'geometry',
      };
    },
  },

  {
    id: 'performance_limits',
    name: 'Performance Limits',
    description: 'Check for performance-impacting configurations',
    severity: 'warning',
    dependencies: ['boxParams.current.dimensions', 'boxParams.current.joints'],
    validator: (state: RootState) => {
      const dimensions = state.boxParams?.current?.dimensions;
      if (!dimensions) return { isValid: true };

      const { width, height, depth } = dimensions;
      const volume = width * height * depth;

      if (volume > 1000000) { // 1 cubic meter
        return {
          isValid: false,
          message: 'Large dimensions may impact performance',
          path: 'boxParams.current.dimensions',
          metadata: { volume },
        };
      }

      return { isValid: true };
    },
  },
];

// Validation middleware
export const validationMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const result = next(action);

    // Skip validation for validation actions to prevent infinite loops
    if (action.type.startsWith('validation/') || action.type.startsWith('sync/')) {
      return result;
    }

    const state = api.getState();

    // Schedule validation
    scheduleValidation(api.dispatch, state, action.type);

    return result;
  };

// Synchronization middleware
export const synchronizationMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const result = next(action);

    if (!action.type.startsWith('sync/')) {
      const state = api.getState();
      scheduleSynchronization(api.dispatch, state, action);
    }

    return result;
  };

// Validation scheduler
let validationTimeout: NodeJS.Timeout | null = null;

function scheduleValidation(dispatch: Dispatch, state: RootState, triggerAction: string): void {
  if (validationTimeout) {
    clearTimeout(validationTimeout);
  }

  validationTimeout = setTimeout(() => {
    runValidation(dispatch, state, triggerAction);
  }, 100); // Debounce validation for 100ms
}

async function runValidation(dispatch: Dispatch, state: RootState, triggerAction: string): Promise<void> {
  const startTime = performance.now();

  dispatch(validationSlice.actions.setValidating(true));

  try {
    const rules = state.validation?.rules || createBuiltInRules();
    const violations: ValidationViolation[] = [];

    for (const rule of rules) {
      const ruleStartTime = performance.now();

      try {
        const result = rule.validator(state);

        if (!result.isValid) {
          violations.push({
            ruleId: rule.id,
            severity: rule.severity,
            message: result.message || 'Validation failed',
            path: result.path || 'unknown',
            timestamp: new Date(),
            suggestedFix: result.suggestedFix,
            isAutoFixable: !!rule.autoFix,
          });
        }

        const ruleEndTime = performance.now();
        dispatch(validationSlice.actions.updateRulePerformance({
          ruleId: rule.id,
          duration: ruleEndTime - ruleStartTime,
        }));
      } catch (error) {
        console.error(`Validation rule ${rule.id} failed:`, error);
      }
    }

    const endTime = performance.now();

    dispatch(validationSlice.actions.setValidationResults({
      violations,
      duration: endTime - startTime,
      triggerAction,
    }));

    // Apply auto-fixes if enabled
    if (state.validation?.autoFixEnabled) {
      await applyAutoFixes(dispatch, state, violations);
    }

  } finally {
    dispatch(validationSlice.actions.setValidating(false));
  }
}

async function applyAutoFixes(dispatch: Dispatch, state: RootState, violations: ValidationViolation[]): Promise<void> {
  const rules = state.validation?.rules || createBuiltInRules();
  let appliedFixes = 0;

  for (const violation of violations) {
    if (!violation.isAutoFixable) continue;

    const rule = rules.find(r => r.id === violation.ruleId);
    if (!rule?.autoFix) continue;

    try {
      const fix = rule.autoFix(state);
      if (fix) {
        // Apply the fix by dispatching appropriate actions
        Object.keys(fix).forEach(sliceName => {
          dispatch({
            type: `${sliceName}/autoFix`,
            payload: fix[sliceName as keyof typeof fix],
          });
        });
        appliedFixes++;
      }
    } catch (error) {
      console.error(`Auto-fix for rule ${rule.id} failed:`, error);
    }
  }

  if (appliedFixes > 0) {
    console.log(`Applied ${appliedFixes} automatic fixes`);
  }
}

// Synchronization scheduler
let syncTimeout: NodeJS.Timeout | null = null;

function scheduleSynchronization(dispatch: Dispatch, state: RootState, action: AnyAction): void {
  if (!state.sync?.autoSync) return;

  if (syncTimeout) {
    clearTimeout(syncTimeout);
  }

  syncTimeout = setTimeout(() => {
    runSynchronization(dispatch, state, action);
  }, 50); // Faster sync scheduling
}

function runSynchronization(dispatch: Dispatch, state: RootState, action: AnyAction): void {
  dispatch(syncSlice.actions.setSyncInProgress(true));

  try {
    // Synchronization logic based on action type
    if (action.type.includes('boxParams')) {
      // Sync geometry with box parameters
      dispatch({
        type: 'geometry/syncWithParams',
        payload: state.boxParams.current,
      });
    }

    if (action.type.includes('geometry/generate')) {
      // Update history when geometry is generated
      dispatch({
        type: 'enhancedHistory/addHistoryEntry',
        payload: {
          params: state.boxParams.current,
          action: 'Geometry generated',
          actionType: 'update',
        },
      });
    }

    // Clear pending sync items
    Object.keys(state.sync?.pendingSync || {}).forEach(key => {
      dispatch(syncSlice.actions.clearPendingSync(key));
    });

  } catch (error) {
    console.error('Synchronization failed:', error);
    dispatch(syncSlice.actions.addSyncConflict({
      source: action.type,
      target: 'sync',
      conflictType: 'dependency_violation',
      details: { error: error.message },
    }));
  } finally {
    dispatch(syncSlice.actions.setSyncInProgress(false));
  }
}

// Initialize validation rules
export const initializeValidation = (dispatch: Dispatch): void => {
  const builtInRules = createBuiltInRules();
  builtInRules.forEach(rule => {
    dispatch(validationSlice.actions.addValidationRule(rule));
  });
};

// Export actions and reducers
export const validationActions = validationSlice.actions;
export const syncActions = syncSlice.actions;
export const validationReducer = validationSlice.reducer;
export const syncReducer = syncSlice.reducer;

// Selectors
export const selectValidationViolations = (state: { validation: ValidationState }) =>
  state.validation.violations;

export const selectValidationErrors = (state: { validation: ValidationState }) =>
  state.validation.violations.filter(v => v.severity === 'error');

export const selectValidationWarnings = (state: { validation: ValidationState }) =>
  state.validation.violations.filter(v => v.severity === 'warning');

export const selectIsValidating = (state: { validation: ValidationState }) =>
  state.validation.isValidating;

export const selectSyncStatus = (state: { sync: SyncState }) => ({
  inProgress: state.sync.syncInProgress,
  lastSync: state.sync.lastSync,
  pendingCount: Object.keys(state.sync.pendingSync).length,
  conflictCount: state.sync.syncConflicts.filter(c => !c.resolved).length,
});

export const selectValidationSummary = (state: { validation: ValidationState }) => {
  const { violations, performance, validationHistory } = state.validation;

  return {
    totalViolations: violations.length,
    errorCount: violations.filter(v => v.severity === 'error').length,
    warningCount: violations.filter(v => v.severity === 'warning').length,
    infoCount: violations.filter(v => v.severity === 'info').length,
    lastValidation: state.validation.lastValidation,
    averageValidationTime: performance.averageValidationTime,
    recentHistory: validationHistory.slice(-5),
  };
};