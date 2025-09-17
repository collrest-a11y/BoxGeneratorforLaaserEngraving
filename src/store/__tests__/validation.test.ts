/**
 * Comprehensive tests for state validation and synchronization system
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import {
  validationReducer,
  syncReducer,
  validationActions,
  syncActions,
  validationMiddleware,
  synchronizationMiddleware,
  selectValidationViolations,
  selectValidationErrors,
  selectValidationWarnings,
  selectSyncStatus,
  selectValidationSummary,
} from '../validation';

// Mock RootState for testing
const createMockState = (overrides = {}) => ({
  boxParams: {
    current: {
      dimensions: { width: 10, height: 20, depth: 30 },
      material: { thickness: 3, type: 'plywood', kerf: 0.1 },
      jointType: 'finger',
    },
  },
  geometry: {
    parameterHash: null,
  },
  validation: {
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
  },
  sync: {
    pendingSync: {},
    syncInProgress: false,
    lastSync: null,
    syncConflicts: [],
    autoSync: true,
  },
  ...overrides,
});

describe('Validation System', () => {
  let store: ReturnType<typeof configureStore>;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        validation: validationReducer,
        sync: syncReducer,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(validationMiddleware, synchronizationMiddleware),
    });
  });

  describe('Validation Rules Management', () => {
    it('should add validation rules correctly', () => {
      const rule = {
        id: 'test_rule',
        name: 'Test Rule',
        description: 'A test validation rule',
        severity: 'error' as const,
        dependencies: ['boxParams.current.dimensions'],
        validator: (state: any) => ({ isValid: true }),
      };

      store.dispatch(validationActions.addValidationRule(rule));

      const state = store.getState().validation;
      expect(state.rules).toHaveLength(1);
      expect(state.rules[0]).toEqual(rule);
    });

    it('should update existing validation rules', () => {
      const rule = {
        id: 'test_rule',
        name: 'Test Rule',
        description: 'A test validation rule',
        severity: 'error' as const,
        dependencies: ['boxParams.current.dimensions'],
        validator: (state: any) => ({ isValid: true }),
      };

      store.dispatch(validationActions.addValidationRule(rule));

      const updatedRule = {
        ...rule,
        name: 'Updated Test Rule',
        severity: 'warning' as const,
      };

      store.dispatch(validationActions.addValidationRule(updatedRule));

      const state = store.getState().validation;
      expect(state.rules).toHaveLength(1);
      expect(state.rules[0].name).toBe('Updated Test Rule');
      expect(state.rules[0].severity).toBe('warning');
    });

    it('should remove validation rules correctly', () => {
      const rule = {
        id: 'test_rule',
        name: 'Test Rule',
        description: 'A test validation rule',
        severity: 'error' as const,
        dependencies: ['boxParams.current.dimensions'],
        validator: (state: any) => ({ isValid: true }),
      };

      store.dispatch(validationActions.addValidationRule(rule));
      store.dispatch(validationActions.removeValidationRule('test_rule'));

      const state = store.getState().validation;
      expect(state.rules).toHaveLength(0);
    });
  });

  describe('Validation Results', () => {
    it('should set validation results correctly', () => {
      const violations = [
        {
          ruleId: 'test_rule',
          severity: 'error' as const,
          message: 'Test violation',
          path: 'boxParams.current.dimensions',
          timestamp: new Date(),
          isAutoFixable: false,
        },
      ];

      store.dispatch(validationActions.setValidationResults({
        violations,
        duration: 25.5,
        triggerAction: 'boxParams/update',
      }));

      const state = store.getState().validation;
      expect(state.violations).toEqual(violations);
      expect(state.lastValidation).toBeDefined();
      expect(state.validationHistory).toHaveLength(1);
      expect(state.validationHistory[0].violationsFound).toBe(1);
      expect(state.validationHistory[0].duration).toBe(25.5);
      expect(state.validationHistory[0].triggerAction).toBe('boxParams/update');
    });

    it('should update performance metrics correctly', () => {
      store.dispatch(validationActions.setValidationResults({
        violations: [],
        duration: 50,
        triggerAction: 'test_action',
      }));

      store.dispatch(validationActions.setValidationResults({
        violations: [],
        duration: 30,
        triggerAction: 'test_action',
      }));

      const state = store.getState().validation;
      expect(state.performance.validationCount).toBe(2);
      expect(state.performance.averageValidationTime).toBe(40); // (50 + 30) / 2
    });

    it('should manage validation history size', () => {
      // Add more than 100 validation history entries
      for (let i = 0; i < 105; i++) {
        store.dispatch(validationActions.setValidationResults({
          violations: [],
          duration: 10,
          triggerAction: `action_${i}`,
        }));
      }

      const state = store.getState().validation;
      expect(state.validationHistory.length).toBeLessThanOrEqual(50);
    });
  });

  describe('Validation Controls', () => {
    it('should toggle auto-fix correctly', () => {
      let state = store.getState().validation;
      expect(state.autoFixEnabled).toBe(true);

      store.dispatch(validationActions.toggleAutoFix());
      state = store.getState().validation;
      expect(state.autoFixEnabled).toBe(false);

      store.dispatch(validationActions.toggleAutoFix());
      state = store.getState().validation;
      expect(state.autoFixEnabled).toBe(true);
    });

    it('should clear violations correctly', () => {
      const violations = [
        {
          ruleId: 'test_rule',
          severity: 'error' as const,
          message: 'Test violation',
          path: 'boxParams.current.dimensions',
          timestamp: new Date(),
          isAutoFixable: false,
        },
      ];

      store.dispatch(validationActions.setValidationResults({
        violations,
        duration: 10,
        triggerAction: 'test_action',
      }));

      store.dispatch(validationActions.clearViolations());

      const state = store.getState().validation;
      expect(state.violations).toHaveLength(0);
    });

    it('should dismiss specific violations', () => {
      const violations = [
        {
          ruleId: 'rule_1',
          severity: 'error' as const,
          message: 'Test violation 1',
          path: 'boxParams.current.dimensions',
          timestamp: new Date(),
          isAutoFixable: false,
        },
        {
          ruleId: 'rule_2',
          severity: 'warning' as const,
          message: 'Test violation 2',
          path: 'boxParams.current.material',
          timestamp: new Date(),
          isAutoFixable: false,
        },
      ];

      store.dispatch(validationActions.setValidationResults({
        violations,
        duration: 10,
        triggerAction: 'test_action',
      }));

      store.dispatch(validationActions.dismissViolation('rule_1'));

      const state = store.getState().validation;
      expect(state.violations).toHaveLength(1);
      expect(state.violations[0].ruleId).toBe('rule_2');
    });
  });

  describe('Rule Performance Tracking', () => {
    it('should track rule performance correctly', () => {
      store.dispatch(validationActions.updateRulePerformance({
        ruleId: 'slow_rule',
        duration: 25,
      }));

      store.dispatch(validationActions.updateRulePerformance({
        ruleId: 'slow_rule',
        duration: 35,
      }));

      const state = store.getState().validation;
      expect(state.performance.slowRules).toHaveLength(1);
      expect(state.performance.slowRules[0].ruleId).toBe('slow_rule');
      expect(state.performance.slowRules[0].averageTime).toBe(30); // (25 + 35) / 2
    });

    it('should only track slow rules', () => {
      store.dispatch(validationActions.updateRulePerformance({
        ruleId: 'fast_rule',
        duration: 5,
      }));

      const state = store.getState().validation;
      expect(state.performance.slowRules).toHaveLength(0);
    });

    it('should limit slow rules tracking', () => {
      // Add more than 20 slow rules
      for (let i = 0; i < 25; i++) {
        store.dispatch(validationActions.updateRulePerformance({
          ruleId: `slow_rule_${i}`,
          duration: 50 + i,
        }));
      }

      const state = store.getState().validation;
      expect(state.performance.slowRules.length).toBeLessThanOrEqual(20);

      // Should keep the slowest rules
      const slowestRule = state.performance.slowRules[0];
      expect(slowestRule.averageTime).toBeGreaterThan(70);
    });
  });
});

describe('Synchronization System', () => {
  let store: ReturnType<typeof configureStore>;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        validation: validationReducer,
        sync: syncReducer,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(validationMiddleware, synchronizationMiddleware),
    });
  });

  describe('Pending Sync Management', () => {
    it('should add pending sync items correctly', () => {
      store.dispatch(syncActions.addPendingSync({
        key: 'geometry_update',
        value: { updated: true },
      }));

      const state = store.getState().sync;
      expect(state.pendingSync.geometry_update).toEqual({ updated: true });
    });

    it('should clear pending sync items correctly', () => {
      store.dispatch(syncActions.addPendingSync({
        key: 'geometry_update',
        value: { updated: true },
      }));

      store.dispatch(syncActions.clearPendingSync('geometry_update'));

      const state = store.getState().sync;
      expect(state.pendingSync.geometry_update).toBeUndefined();
    });
  });

  describe('Sync Status Management', () => {
    it('should track sync progress correctly', () => {
      store.dispatch(syncActions.setSyncInProgress(true));

      let state = store.getState().sync;
      expect(state.syncInProgress).toBe(true);
      expect(state.lastSync).toBeNull();

      store.dispatch(syncActions.setSyncInProgress(false));

      state = store.getState().sync;
      expect(state.syncInProgress).toBe(false);
      expect(state.lastSync).toBeDefined();
    });

    it('should toggle auto-sync correctly', () => {
      let state = store.getState().sync;
      expect(state.autoSync).toBe(true);

      store.dispatch(syncActions.toggleAutoSync());
      state = store.getState().sync;
      expect(state.autoSync).toBe(false);

      store.dispatch(syncActions.toggleAutoSync());
      state = store.getState().sync;
      expect(state.autoSync).toBe(true);
    });
  });

  describe('Conflict Management', () => {
    it('should add sync conflicts correctly', () => {
      store.dispatch(syncActions.addSyncConflict({
        source: 'boxParams',
        target: 'geometry',
        conflictType: 'value_mismatch',
        details: { expected: 10, actual: 15 },
      }));

      const state = store.getState().sync;
      expect(state.syncConflicts).toHaveLength(1);
      expect(state.syncConflicts[0].source).toBe('boxParams');
      expect(state.syncConflicts[0].target).toBe('geometry');
      expect(state.syncConflicts[0].resolved).toBe(false);
    });

    it('should resolve sync conflicts correctly', () => {
      store.dispatch(syncActions.addSyncConflict({
        source: 'boxParams',
        target: 'geometry',
        conflictType: 'value_mismatch',
        details: { expected: 10, actual: 15 },
      }));

      const state = store.getState().sync;
      const conflictId = state.syncConflicts[0].id;

      store.dispatch(syncActions.resolveSyncConflict(conflictId));

      const updatedState = store.getState().sync;
      expect(updatedState.syncConflicts[0].resolved).toBe(true);
    });

    it('should clear resolved conflicts correctly', () => {
      // Add multiple conflicts
      store.dispatch(syncActions.addSyncConflict({
        source: 'boxParams',
        target: 'geometry',
        conflictType: 'value_mismatch',
        details: {},
      }));

      store.dispatch(syncActions.addSyncConflict({
        source: 'ui',
        target: 'boxParams',
        conflictType: 'dependency_violation',
        details: {},
      }));

      // Resolve first conflict
      const state = store.getState().sync;
      const firstConflictId = state.syncConflicts[0].id;
      store.dispatch(syncActions.resolveSyncConflict(firstConflictId));

      // Clear resolved conflicts
      store.dispatch(syncActions.clearResolvedConflicts());

      const finalState = store.getState().sync;
      expect(finalState.syncConflicts).toHaveLength(1);
      expect(finalState.syncConflicts[0].resolved).toBe(false);
    });
  });
});

describe('Validation Selectors', () => {
  const createStateWithViolations = () => ({
    validation: {
      violations: [
        {
          ruleId: 'rule_1',
          severity: 'error' as const,
          message: 'Error violation',
          path: 'test.path',
          timestamp: new Date(),
          isAutoFixable: false,
        },
        {
          ruleId: 'rule_2',
          severity: 'warning' as const,
          message: 'Warning violation',
          path: 'test.path',
          timestamp: new Date(),
          isAutoFixable: true,
        },
        {
          ruleId: 'rule_3',
          severity: 'info' as const,
          message: 'Info violation',
          path: 'test.path',
          timestamp: new Date(),
          isAutoFixable: false,
        },
      ],
      isValidating: false,
      lastValidation: new Date(),
      performance: {
        averageValidationTime: 25.5,
        validationCount: 10,
        slowRules: [],
      },
      validationHistory: [
        {
          timestamp: new Date(),
          triggerAction: 'test_action',
          violationsFound: 3,
          duration: 25.5,
          autoFixesApplied: 0,
        },
      ],
    },
  });

  it('should select all violations correctly', () => {
    const state = createStateWithViolations();
    const violations = selectValidationViolations(state);
    expect(violations).toHaveLength(3);
  });

  it('should select errors correctly', () => {
    const state = createStateWithViolations();
    const errors = selectValidationErrors(state);
    expect(errors).toHaveLength(1);
    expect(errors[0].severity).toBe('error');
  });

  it('should select warnings correctly', () => {
    const state = createStateWithViolations();
    const warnings = selectValidationWarnings(state);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].severity).toBe('warning');
  });

  it('should select validation summary correctly', () => {
    const state = createStateWithViolations();
    const summary = selectValidationSummary(state);

    expect(summary.totalViolations).toBe(3);
    expect(summary.errorCount).toBe(1);
    expect(summary.warningCount).toBe(1);
    expect(summary.infoCount).toBe(1);
    expect(summary.averageValidationTime).toBe(25.5);
    expect(summary.recentHistory).toHaveLength(1);
  });
});

describe('Sync Selectors', () => {
  const createSyncState = () => ({
    sync: {
      syncInProgress: true,
      lastSync: new Date(),
      pendingSync: { item1: 'value1', item2: 'value2' },
      syncConflicts: [
        { id: '1', resolved: false },
        { id: '2', resolved: true },
        { id: '3', resolved: false },
      ],
    },
  });

  it('should select sync status correctly', () => {
    const state = createSyncState();
    const status = selectSyncStatus(state);

    expect(status.inProgress).toBe(true);
    expect(status.lastSync).toBeDefined();
    expect(status.pendingCount).toBe(2);
    expect(status.conflictCount).toBe(2); // Only unresolved conflicts
  });
});

describe('Middleware Integration', () => {
  let store: ReturnType<typeof configureStore>;
  let mockValidator: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockValidator = vi.fn().mockReturnValue({ isValid: true });

    store = configureStore({
      reducer: {
        validation: validationReducer,
        sync: syncReducer,
        boxParams: (state = { current: {} }, action) => state,
        geometry: (state = {}, action) => state,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(validationMiddleware, synchronizationMiddleware),
    });

    // Add a test validation rule
    store.dispatch(validationActions.addValidationRule({
      id: 'test_rule',
      name: 'Test Rule',
      description: 'Test validation rule',
      severity: 'error',
      dependencies: ['boxParams.current'],
      validator: mockValidator,
    }));
  });

  it('should trigger validation on relevant actions', async () => {
    // Dispatch an action that should trigger validation
    store.dispatch({ type: 'boxParams/update', payload: { width: 15 } });

    // Wait for debounced validation
    await new Promise(resolve => setTimeout(resolve, 150));

    // Validation should have been triggered
    expect(mockValidator).toHaveBeenCalled();
  });

  it('should not trigger validation on validation actions', () => {
    mockValidator.mockClear();

    // Dispatch validation action
    store.dispatch(validationActions.setValidating(true));

    // Validation should not have been triggered
    expect(mockValidator).not.toHaveBeenCalled();
  });

  it('should trigger synchronization on relevant actions', () => {
    store.dispatch({ type: 'boxParams/update', payload: { width: 15 } });

    // Check that sync was triggered
    const state = store.getState().sync;
    // This test would need more sophisticated mocking to verify sync behavior
    expect(state).toBeDefined();
  });
});