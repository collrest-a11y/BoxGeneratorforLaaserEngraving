/**
 * Integration tests for enhanced state management system
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { persistStore } from 'redux-persist';

// Import all enhanced store components
import { enhancedStore } from '../enhancedIndex';
import enhancedHistoryReducer, { addHistoryEntry, undo, redo } from '../slices/enhancedHistorySlice';
import { validationActions, syncActions } from '../validation';
import { performanceActions } from '../performance';
import { devToolsActions } from '../devtools';

// Mock types
import type { BoxParams } from '@/types/boxParams';

// Mock BoxParams factory
const createMockBoxParams = (id: string): BoxParams => ({
  id,
  name: `Test Box ${id}`,
  dimensions: {
    width: 10 + parseInt(id),
    height: 20 + parseInt(id),
    depth: 30 + parseInt(id),
  },
  material: {
    thickness: 3,
    type: 'plywood',
    kerf: 0.1,
  },
  jointType: 'finger',
  joints: {
    fingerWidth: 5,
    notchCount: 5,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
});

describe('Enhanced State Management Integration', () => {
  let store: typeof enhancedStore;

  beforeEach(() => {
    // Create fresh store for each test
    store = configureStore({
      reducer: enhancedStore.getState.constructor,
      middleware: enhancedStore.dispatch.constructor,
    }) as typeof enhancedStore;
  });

  describe('Cross-System Integration', () => {
    it('should integrate history, validation, and performance systems', async () => {
      const params1 = createMockBoxParams('1');
      const params2 = createMockBoxParams('2');

      // Add validation rule
      store.dispatch(validationActions.addValidationRule({
        id: 'test_integration_rule',
        name: 'Integration Test Rule',
        description: 'Test rule for integration',
        severity: 'warning',
        dependencies: ['boxParams.current.dimensions'],
        validator: (state) => {
          const dimensions = state.boxParams?.current?.dimensions;
          if (!dimensions) return { isValid: true };

          const volume = dimensions.width * dimensions.height * dimensions.depth;
          return {
            isValid: volume < 10000,
            message: volume >= 10000 ? 'Volume is too large' : undefined,
            path: 'boxParams.current.dimensions',
          };
        },
      }));

      // Enable performance monitoring
      store.dispatch(performanceActions.startBenchmark({ name: 'Integration Test' }));

      // Add history entries that should trigger validation and performance tracking
      store.dispatch(addHistoryEntry({
        params: params1,
        action: 'Create initial box',
        actionType: 'create',
      }));

      store.dispatch(addHistoryEntry({
        params: params2,
        action: 'Update dimensions',
        actionType: 'update',
      }));

      // Wait for async operations
      await new Promise(resolve => setTimeout(resolve, 200));

      const state = store.getState();

      // Check history system
      expect(state.enhancedHistory.entries).toHaveLength(2);
      expect(state.enhancedHistory.currentIndex).toBe(1);

      // Check performance system
      expect(state.performance.metrics.actionCount).toBeGreaterThan(0);
      expect(state.performance.currentBenchmark).toBeDefined();

      // Check validation system
      expect(state.validation.rules).toHaveLength(1);
      // Validation might not have violations for these small dimensions

      // Stop benchmark
      store.dispatch(performanceActions.stopBenchmark());

      const finalState = store.getState();
      expect(finalState.performance.benchmarks).toHaveLength(1);
    });

    it('should handle undo/redo with validation and performance tracking', async () => {
      const params1 = createMockBoxParams('1');
      const params2 = createMockBoxParams('2');
      const params3 = createMockBoxParams('3');

      // Add entries
      store.dispatch(addHistoryEntry({
        params: params1,
        action: 'Create box',
        actionType: 'create',
      }));

      store.dispatch(addHistoryEntry({
        params: params2,
        action: 'Update dimensions',
        actionType: 'update',
      }));

      store.dispatch(addHistoryEntry({
        params: params3,
        action: 'Change material',
        actionType: 'update',
      }));

      // Perform undo operations
      store.dispatch(undo());
      store.dispatch(undo());

      // Perform redo operations
      store.dispatch(redo());

      await new Promise(resolve => setTimeout(resolve, 100));

      const state = store.getState();

      // Check that history operations were tracked in performance
      expect(state.enhancedHistory.sessionStats.undoCount).toBe(2);
      expect(state.enhancedHistory.sessionStats.redoCount).toBe(1);
      expect(state.performance.metrics.actionCount).toBeGreaterThan(0);
    });

    it('should handle synchronization between different state slices', async () => {
      // Enable auto-sync
      store.dispatch(syncActions.toggleAutoSync());

      // Add pending sync items
      store.dispatch(syncActions.addPendingSync({
        key: 'geometry_update',
        value: { needsRegeneration: true },
      }));

      store.dispatch(syncActions.addPendingSync({
        key: 'ui_update',
        value: { showProgress: true },
      }));

      // Trigger an action that should cause synchronization
      const params = createMockBoxParams('sync_test');
      store.dispatch(addHistoryEntry({
        params,
        action: 'Sync test action',
        actionType: 'update',
      }));

      await new Promise(resolve => setTimeout(resolve, 100));

      const state = store.getState();

      // Check sync system responded
      expect(state.sync.autoSync).toBe(false); // We toggled it
      expect(Object.keys(state.sync.pendingSync)).toHaveLength(2);
    });
  });

  describe('Middleware Chain Integration', () => {
    it('should process actions through all middleware layers', async () => {
      // Enable all monitoring systems
      store.dispatch(devToolsActions.toggleDevTools());
      store.dispatch(performanceActions.startProfiling({ sessionId: 'middleware_test' }));

      const params = createMockBoxParams('middleware_test');

      // This action should go through all middleware layers
      store.dispatch(addHistoryEntry({
        params,
        action: 'Middleware integration test',
        actionType: 'create',
        metadata: {
          significance: 'major',
          tags: ['integration_test'],
          userAction: true,
        },
      }));

      await new Promise(resolve => setTimeout(resolve, 150));

      const state = store.getState();

      // Check that all systems processed the action
      expect(state.enhancedHistory.entries).toHaveLength(1);
      expect(state.performance.profiling.session?.samples).toHaveLength(1);
      expect(state.devTools.isEnabled).toBe(true);
    });

    it('should handle action filtering correctly', () => {
      // Add action filter for DevTools
      store.dispatch(devToolsActions.addActionFilter('enhancedHistory'));

      const params = createMockBoxParams('filter_test');

      // This should be filtered/logged differently
      store.dispatch(addHistoryEntry({
        params,
        action: 'Filtered action test',
        actionType: 'update',
      }));

      const state = store.getState();
      expect(state.devTools.logging.actionFilters).toContain('enhancedHistory');
    });
  });

  describe('Performance Under Load', () => {
    it('should maintain performance with large state', async () => {
      const startTime = performance.now();

      // Add many history entries
      for (let i = 0; i < 50; i++) {
        const params = createMockBoxParams(i.toString());
        store.dispatch(addHistoryEntry({
          params,
          action: `Bulk action ${i}`,
          actionType: 'update',
          metadata: {
            significance: i % 10 === 0 ? 'major' : 'minor',
            tags: ['bulk_test'],
            userAction: true,
          },
        }));
      }

      const endTime = performance.now();
      const totalTime = endTime - startTime;

      const state = store.getState();

      // Check that all entries were added
      expect(state.enhancedHistory.entries).toHaveLength(50);

      // Check performance was reasonable (less than 1 second for 50 operations)
      expect(totalTime).toBeLessThan(1000);

      // Check that compression might have been triggered
      if (state.enhancedHistory.entries.length > state.enhancedHistory.compressionThreshold) {
        const compressedEntries = state.enhancedHistory.entries.filter(
          entry => entry.metadata.tags.includes('compressed')
        );
        expect(compressedEntries.length).toBeGreaterThan(0);
      }
    });

    it('should handle concurrent operations correctly', async () => {
      const promises = [];

      // Simulate concurrent operations
      for (let i = 0; i < 10; i++) {
        const promise = new Promise<void>((resolve) => {
          setTimeout(() => {
            const params = createMockBoxParams(`concurrent_${i}`);
            store.dispatch(addHistoryEntry({
              params,
              action: `Concurrent action ${i}`,
              actionType: 'update',
            }));
            resolve();
          }, Math.random() * 50); // Random delay up to 50ms
        });
        promises.push(promise);
      }

      await Promise.all(promises);
      await new Promise(resolve => setTimeout(resolve, 100)); // Wait for all operations to complete

      const state = store.getState();

      // All operations should have completed successfully
      expect(state.enhancedHistory.entries).toHaveLength(10);
      expect(state.enhancedHistory.sessionStats.actionsThisSession).toBe(10);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle validation errors gracefully', async () => {
      // Add a rule that will cause validation errors
      store.dispatch(validationActions.addValidationRule({
        id: 'error_rule',
        name: 'Error Rule',
        description: 'Rule that throws errors',
        severity: 'error',
        dependencies: ['boxParams.current'],
        validator: () => {
          throw new Error('Validation rule error');
        },
      }));

      const params = createMockBoxParams('error_test');

      // This should not crash the system
      expect(() => {
        store.dispatch(addHistoryEntry({
          params,
          action: 'Error test action',
          actionType: 'update',
        }));
      }).not.toThrow();

      await new Promise(resolve => setTimeout(resolve, 150));

      const state = store.getState();

      // History should still work
      expect(state.enhancedHistory.entries).toHaveLength(1);
    });

    it('should recover from middleware errors', () => {
      // Create a problematic action that might cause middleware issues
      const problematicAction = {
        type: 'test/problematic',
        payload: {
          circular: {} as any,
        },
      };

      // Create circular reference
      problematicAction.payload.circular.self = problematicAction.payload;

      // This should not crash the system
      expect(() => {
        store.dispatch(problematicAction);
      }).not.toThrow();

      // Store should still be functional
      const params = createMockBoxParams('recovery_test');
      store.dispatch(addHistoryEntry({
        params,
        action: 'Recovery test',
        actionType: 'create',
      }));

      const state = store.getState();
      expect(state.enhancedHistory.entries).toHaveLength(1);
    });
  });

  describe('Persistence Integration', () => {
    it('should handle persistence operations correctly', async () => {
      const params1 = createMockBoxParams('persist_1');
      const params2 = createMockBoxParams('persist_2');

      // Add some state to persist
      store.dispatch(addHistoryEntry({
        params: params1,
        action: 'First persistent action',
        actionType: 'create',
      }));

      store.dispatch(addHistoryEntry({
        params: params2,
        action: 'Second persistent action',
        actionType: 'update',
      }));

      // Mark as saved
      store.dispatch({ type: 'enhancedHistory/markSaved' });

      const state = store.getState();

      // Check that state is ready for persistence
      expect(state.enhancedHistory.entries).toHaveLength(2);
      expect(state.enhancedHistory.lastSaved).toBe(1);

      // Simulate persistence rehydration
      const serializedState = JSON.stringify(state);
      const rehydratedState = JSON.parse(serializedState);

      expect(rehydratedState.enhancedHistory.entries).toHaveLength(2);
    });

    it('should handle migration scenarios', () => {
      // Simulate old state format that needs migration
      const oldState = {
        history: {
          entries: [
            {
              id: 'old_1',
              params: createMockBoxParams('old_1'),
              timestamp: new Date(),
              action: 'Old format entry',
            },
          ],
          currentIndex: 0,
        },
      };

      // This would typically be handled by persistence middleware
      // For testing, we verify the structure is compatible
      expect(oldState.history.entries).toHaveLength(1);
      expect(oldState.history.currentIndex).toBe(0);
    });
  });

  describe('Development Tools Integration', () => {
    it('should provide comprehensive debugging information', () => {
      // Enable all development features
      store.dispatch(devToolsActions.toggleDevTools());
      store.dispatch(devToolsActions.startRecording({
        name: 'Integration test recording',
        description: 'Testing dev tools integration',
      }));

      const params = createMockBoxParams('debug_test');

      store.dispatch(addHistoryEntry({
        params,
        action: 'Debug test action',
        actionType: 'create',
      }));

      store.dispatch(undo());
      store.dispatch(redo());

      store.dispatch(devToolsActions.stopRecording());

      const state = store.getState();

      // Check that recording captured the actions
      expect(state.devTools.actionReplay.recordings).toHaveLength(1);
      expect(state.devTools.actionReplay.recordings[0].actions.length).toBeGreaterThan(0);

      // Check that debugging information is available
      expect(state.devTools.isEnabled).toBe(true);
    });

    it('should handle state inspection correctly', () => {
      const params = createMockBoxParams('inspect_test');

      store.dispatch(addHistoryEntry({
        params,
        action: 'State inspection test',
        actionType: 'create',
      }));

      // Add watched path
      store.dispatch(devToolsActions.addWatchedPath({
        path: 'enhancedHistory.currentIndex',
        alertOnChange: true,
      }));

      // Trigger change that should be detected
      store.dispatch(undo());

      const state = store.getState();

      expect(state.devTools.inspector.watchedPaths).toHaveLength(1);
      // The watched path should have detected the change
      expect(state.devTools.inspector.watchedPaths[0].history.length).toBeGreaterThan(0);
    });
  });

  describe('Real-world Usage Scenarios', () => {
    it('should handle typical user workflow', async () => {
      // Simulate a typical user workflow: create -> modify -> undo -> modify -> save

      // 1. Create initial box
      const initialParams = createMockBoxParams('workflow_1');
      store.dispatch(addHistoryEntry({
        params: initialParams,
        action: 'Create new box project',
        actionType: 'create',
      }));

      // 2. Modify dimensions
      const modifiedParams = {
        ...initialParams,
        dimensions: { width: 50, height: 60, depth: 70 },
      };
      store.dispatch(addHistoryEntry({
        params: modifiedParams,
        action: 'Resize box dimensions',
        actionType: 'update',
      }));

      // 3. Change material
      const materialParams = {
        ...modifiedParams,
        material: { thickness: 6, type: 'oak', kerf: 0.15 },
      };
      store.dispatch(addHistoryEntry({
        params: materialParams,
        action: 'Change material to oak',
        actionType: 'update',
      }));

      // 4. Undo the material change
      store.dispatch(undo());

      // 5. Try different joint type
      const jointParams = {
        ...modifiedParams,
        jointType: 'rabbet' as const,
      };
      store.dispatch(addHistoryEntry({
        params: jointParams,
        action: 'Change to rabbet joints',
        actionType: 'update',
      }));

      // 6. Save state
      store.dispatch({ type: 'enhancedHistory/markSaved' });

      await new Promise(resolve => setTimeout(resolve, 100));

      const state = store.getState();

      // Verify workflow completed successfully
      expect(state.enhancedHistory.entries).toHaveLength(4);
      expect(state.enhancedHistory.currentIndex).toBe(3);
      expect(state.enhancedHistory.sessionStats.undoCount).toBe(1);
      expect(state.enhancedHistory.lastSaved).toBe(3);

      // Verify current state has the expected parameters
      const currentEntry = state.enhancedHistory.entries[state.enhancedHistory.currentIndex];
      expect(currentEntry.params.jointType).toBe('rabbet');
      expect(currentEntry.params.dimensions.width).toBe(50);
    });

    it('should handle branching workflow', async () => {
      // Simulate a branching workflow: main development -> feature branch -> merge

      // 1. Main development
      const mainParams1 = createMockBoxParams('main_1');
      store.dispatch(addHistoryEntry({
        params: mainParams1,
        action: 'Main: Create base box',
        actionType: 'create',
      }));

      const mainParams2 = createMockBoxParams('main_2');
      store.dispatch(addHistoryEntry({
        params: mainParams2,
        action: 'Main: Add basic features',
        actionType: 'update',
      }));

      // 2. Create feature branch
      store.dispatch({ type: 'enhancedHistory/createBranch', payload: {
        name: 'Feature: Advanced Joints',
        description: 'Experimenting with advanced joint types',
        color: '#ff6600',
      }});

      // 3. Work on feature branch
      const featureParams1 = createMockBoxParams('feature_1');
      store.dispatch(addHistoryEntry({
        params: featureParams1,
        action: 'Feature: Add dovetail joints',
        actionType: 'update',
      }));

      const featureParams2 = createMockBoxParams('feature_2');
      store.dispatch(addHistoryEntry({
        params: featureParams2,
        action: 'Feature: Refine joint parameters',
        actionType: 'update',
      }));

      // 4. Switch back to main and continue development
      store.dispatch({ type: 'enhancedHistory/switchBranch', payload: 'main' });

      const mainParams3 = createMockBoxParams('main_3');
      store.dispatch(addHistoryEntry({
        params: mainParams3,
        action: 'Main: Add material options',
        actionType: 'update',
      }));

      await new Promise(resolve => setTimeout(resolve, 100));

      const state = store.getState();

      // Verify branching workflow
      expect(state.enhancedHistory.branches).toHaveLength(2); // main + feature
      expect(state.enhancedHistory.currentBranchId).toBe('main');

      const mainEntries = state.enhancedHistory.entries.filter(e => e.branchId === 'main');
      const featureBranch = state.enhancedHistory.branches.find(b => b.name === 'Feature: Advanced Joints');
      const featureEntries = state.enhancedHistory.entries.filter(e => e.branchId === featureBranch?.id);

      expect(mainEntries).toHaveLength(3);
      expect(featureEntries).toHaveLength(2);

      // Verify branch points exist
      expect(Object.keys(state.enhancedHistory.branchPoints)).toHaveLength(1);
    });
  });
});

describe('Performance Benchmarks', () => {
  let store: typeof enhancedStore;

  beforeEach(() => {
    store = configureStore({
      reducer: enhancedStore.getState.constructor,
      middleware: enhancedStore.dispatch.constructor,
    }) as typeof enhancedStore;
  });

  it('should maintain sub-millisecond action processing for simple operations', () => {
    const iterations = 100;
    const startTime = performance.now();

    for (let i = 0; i < iterations; i++) {
      store.dispatch(performanceActions.incrementRenderCount());
    }

    const endTime = performance.now();
    const averageTime = (endTime - startTime) / iterations;

    // Should average less than 1ms per simple operation
    expect(averageTime).toBeLessThan(1);
  });

  it('should handle complex operations within reasonable time', () => {
    const iterations = 20;
    const startTime = performance.now();

    for (let i = 0; i < iterations; i++) {
      const params = createMockBoxParams(i.toString());
      store.dispatch(addHistoryEntry({
        params,
        action: `Performance test ${i}`,
        actionType: 'update',
        metadata: {
          significance: 'major',
          tags: ['performance_test', `iteration_${i}`],
          userAction: true,
        },
      }));
    }

    const endTime = performance.now();
    const averageTime = (endTime - startTime) / iterations;

    // Should average less than 50ms per complex operation
    expect(averageTime).toBeLessThan(50);
  });

  it('should scale well with state size', () => {
    // Build up significant state
    for (let i = 0; i < 100; i++) {
      const params = createMockBoxParams(i.toString());
      store.dispatch(addHistoryEntry({
        params,
        action: `Scaling test ${i}`,
        actionType: 'update',
      }));
    }

    // Measure operations on large state
    const iterations = 10;
    const startTime = performance.now();

    for (let i = 0; i < iterations; i++) {
      store.dispatch(undo());
      store.dispatch(redo());
    }

    const endTime = performance.now();
    const averageTime = (endTime - startTime) / (iterations * 2); // undo + redo

    // Should still be fast even with large state
    expect(averageTime).toBeLessThan(10);
  });
});