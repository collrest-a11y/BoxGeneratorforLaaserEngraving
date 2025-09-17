/**
 * Comprehensive tests for enhanced history system with branching
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import enhancedHistoryReducer, {
  addHistoryEntry,
  undo,
  redo,
  createBranch,
  switchBranch,
  navigateToEntry,
  squashEntries,
  selectCurrentEntry,
  selectCanUndo,
  selectCanRedo,
  selectCurrentBranch,
  selectBranchEntries,
} from '../slices/enhancedHistorySlice';
import type { BoxParams } from '@/types/boxParams';

// Mock BoxParams for testing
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

describe('Enhanced History System', () => {
  let store: ReturnType<typeof configureStore>;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        enhancedHistory: enhancedHistoryReducer,
      },
    });
  });

  describe('Basic History Operations', () => {
    it('should add history entries correctly', () => {
      const params1 = createMockBoxParams('1');
      const params2 = createMockBoxParams('2');

      // Add first entry
      store.dispatch(addHistoryEntry({
        params: params1,
        action: 'Create box',
        actionType: 'create',
      }));

      let state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(1);
      expect(state.currentIndex).toBe(0);
      expect(state.entries[0].params.id).toBe('1');
      expect(state.entries[0].branchId).toBe('main');

      // Add second entry
      store.dispatch(addHistoryEntry({
        params: params2,
        action: 'Update dimensions',
        actionType: 'update',
      }));

      state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(2);
      expect(state.currentIndex).toBe(1);
      expect(state.entries[1].params.id).toBe('2');
    });

    it('should handle undo/redo correctly', () => {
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

      let state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(2);
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('3');

      // Test undo
      store.dispatch(undo());
      state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(1);
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('2');

      // Test another undo
      store.dispatch(undo());
      state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(0);
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('1');

      // Test redo
      store.dispatch(redo());
      state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(1);
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('2');

      // Test can undo/redo selectors
      expect(selectCanUndo({ enhancedHistory: state })).toBe(true);
      expect(selectCanRedo({ enhancedHistory: state })).toBe(true);
    });

    it('should handle navigation to specific entries', () => {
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

      let state = store.getState().enhancedHistory;
      const entryId = state.entries[0].id;

      // Navigate to first entry
      store.dispatch(navigateToEntry({ entryId }));
      state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(0);
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('1');

      // Navigate by index
      store.dispatch(navigateToEntry({ index: 2 }));
      state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(2);
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('3');
    });
  });

  describe('Branching System', () => {
    beforeEach(() => {
      // Set up initial history
      const params1 = createMockBoxParams('1');
      const params2 = createMockBoxParams('2');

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
    });

    it('should create branches correctly', () => {
      // Create a new branch
      store.dispatch(createBranch({
        name: 'Feature Branch',
        description: 'Testing new features',
        color: '#ff6600',
      }));

      const state = store.getState().enhancedHistory;
      expect(state.branches).toHaveLength(2); // main + new branch
      expect(state.currentBranchId).not.toBe('main');

      const currentBranch = selectCurrentBranch({ enhancedHistory: state });
      expect(currentBranch?.name).toBe('Feature Branch');
      expect(currentBranch?.description).toBe('Testing new features');
      expect(currentBranch?.color).toBe('#ff6600');
    });

    it('should switch between branches correctly', () => {
      // Create branch and add entry
      store.dispatch(createBranch({
        name: 'Feature Branch',
        description: 'Testing new features',
      }));

      const params3 = createMockBoxParams('3');
      store.dispatch(addHistoryEntry({
        params: params3,
        action: 'Add feature',
        actionType: 'update',
      }));

      let state = store.getState().enhancedHistory;
      const featureBranchId = state.currentBranchId;

      // Switch back to main
      store.dispatch(switchBranch('main'));
      state = store.getState().enhancedHistory;
      expect(state.currentBranchId).toBe('main');

      const mainEntries = selectBranchEntries({ enhancedHistory: state }, 'main');
      expect(mainEntries).toHaveLength(2);

      // Switch back to feature branch
      store.dispatch(switchBranch(featureBranchId));
      state = store.getState().enhancedHistory;
      expect(state.currentBranchId).toBe(featureBranchId);

      const featureEntries = selectBranchEntries({ enhancedHistory: state }, featureBranchId);
      expect(featureEntries).toHaveLength(1);
      expect(featureEntries[0].params.id).toBe('3');
    });

    it('should handle undo/redo within branches correctly', () => {
      // Create branch
      store.dispatch(createBranch({
        name: 'Feature Branch',
      }));

      const params3 = createMockBoxParams('3');
      const params4 = createMockBoxParams('4');

      store.dispatch(addHistoryEntry({
        params: params3,
        action: 'Add feature 1',
        actionType: 'update',
      }));

      store.dispatch(addHistoryEntry({
        params: params4,
        action: 'Add feature 2',
        actionType: 'update',
      }));

      let state = store.getState().enhancedHistory;
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('4');

      // Undo within branch
      store.dispatch(undo());
      state = store.getState().enhancedHistory;
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('3');

      // Should not be able to undo further (branch boundary)
      expect(selectCanUndo({ enhancedHistory: state })).toBe(false);

      // Redo
      store.dispatch(redo());
      state = store.getState().enhancedHistory;
      expect(selectCurrentEntry({ enhancedHistory: state })?.params.id).toBe('4');
    });

    it('should delete branches correctly', () => {
      // Create branch and add entries
      store.dispatch(createBranch({
        name: 'Temporary Branch',
      }));

      const state = store.getState().enhancedHistory;
      const tempBranchId = state.currentBranchId;

      const params3 = createMockBoxParams('3');
      store.dispatch(addHistoryEntry({
        params: params3,
        action: 'Temporary change',
        actionType: 'update',
      }));

      // Delete the branch
      store.dispatch({ type: 'enhancedHistory/deleteBranch', payload: tempBranchId });

      const finalState = store.getState().enhancedHistory;
      expect(finalState.branches).toHaveLength(1); // Only main branch
      expect(finalState.currentBranchId).toBe('main');

      // Entries from deleted branch should be gone
      const allEntries = finalState.entries;
      expect(allEntries.find(e => e.params.id === '3')).toBeUndefined();
    });
  });

  describe('Advanced Operations', () => {
    beforeEach(() => {
      // Set up history with multiple entries
      for (let i = 1; i <= 5; i++) {
        const params = createMockBoxParams(i.toString());
        store.dispatch(addHistoryEntry({
          params,
          action: `Action ${i}`,
          actionType: 'update',
        }));
      }
    });

    it('should squash entries correctly', () => {
      let state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(5);

      // Squash entries 1-3 (indices 1, 2, 3)
      store.dispatch(squashEntries({
        startIndex: 1,
        endIndex: 3,
        newAction: 'Squashed actions 2-4',
      }));

      state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(3); // 5 - 3 + 1 = 3
      expect(state.entries[1].action).toBe('Squashed actions 2-4');
      expect(state.entries[1].actionType).toBe('batch');
    });

    it('should handle batch operations correctly', () => {
      // Start batch
      store.dispatch({ type: 'enhancedHistory/startBatch' });

      const params6 = createMockBoxParams('6');
      const params7 = createMockBoxParams('7');

      // These should not create individual entries
      store.dispatch(addHistoryEntry({
        params: params6,
        action: 'Batch action 1',
        actionType: 'update',
      }));

      store.dispatch(addHistoryEntry({
        params: params7,
        action: 'Batch action 2',
        actionType: 'update',
      }));

      let state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(5); // No new entries added during batch

      // End batch
      store.dispatch({
        type: 'enhancedHistory/endBatch',
        payload: {
          params: params7,
          action: 'Batch completed',
          actionType: 'batch',
        },
      });

      state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(6); // One batch entry added
      expect(state.entries[5].actionType).toBe('batch');
      expect(state.entries[5].metadata.batchId).toBeDefined();
    });

    it('should handle compression correctly', () => {
      // Add many more entries to trigger compression threshold
      for (let i = 6; i <= 120; i++) {
        const params = createMockBoxParams(i.toString());
        store.dispatch(addHistoryEntry({
          params,
          action: `Action ${i}`,
          actionType: 'update',
          metadata: { significance: 'minor' },
        }));
      }

      let state = store.getState().enhancedHistory;
      expect(state.entries.length).toBeGreaterThan(100);

      // Trigger compression
      store.dispatch({ type: 'enhancedHistory/compressHistory' });

      state = store.getState().enhancedHistory;

      // Check that compression occurred
      const compressedEntries = state.entries.filter(entry =>
        entry.metadata.tags.includes('compressed')
      );
      expect(compressedEntries.length).toBeGreaterThan(0);
    });
  });

  describe('Performance and Analytics', () => {
    it('should track session statistics correctly', () => {
      const params1 = createMockBoxParams('1');
      const params2 = createMockBoxParams('2');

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

      store.dispatch(undo());
      store.dispatch(redo());

      const state = store.getState().enhancedHistory;
      expect(state.sessionStats.actionsThisSession).toBe(2);
      expect(state.sessionStats.undoCount).toBe(1);
      expect(state.sessionStats.redoCount).toBe(1);
    });

    it('should maintain index cache correctly', () => {
      const params1 = createMockBoxParams('1');
      const params2 = createMockBoxParams('2');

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

      const state = store.getState().enhancedHistory;

      // Check that cache is populated
      expect(Object.keys(state.indexCache)).toHaveLength(2);

      const firstEntryId = state.entries[0].id;
      const secondEntryId = state.entries[1].id;

      expect(state.indexCache[firstEntryId]).toBe(0);
      expect(state.indexCache[secondEntryId]).toBe(1);
    });

    it('should maintain history limits correctly', () => {
      // Configure smaller limits for testing
      store.dispatch({
        type: 'enhancedHistory/configureHistory',
        payload: { maxEntries: 3 },
      });

      // Add more entries than the limit
      for (let i = 1; i <= 5; i++) {
        const params = createMockBoxParams(i.toString());
        store.dispatch(addHistoryEntry({
          params,
          action: `Action ${i}`,
          actionType: 'update',
        }));
      }

      const state = store.getState().enhancedHistory;
      expect(state.entries).toHaveLength(3);

      // Should keep the most recent entries
      expect(state.entries[0].params.id).toBe('3');
      expect(state.entries[1].params.id).toBe('4');
      expect(state.entries[2].params.id).toBe('5');
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle empty history gracefully', () => {
      const state = store.getState().enhancedHistory;

      expect(selectCurrentEntry({ enhancedHistory: state })).toBeNull();
      expect(selectCanUndo({ enhancedHistory: state })).toBe(false);
      expect(selectCanRedo({ enhancedHistory: state })).toBe(false);

      // Undo/redo on empty history should not crash
      store.dispatch(undo());
      store.dispatch(redo());

      const finalState = store.getState().enhancedHistory;
      expect(finalState.currentIndex).toBe(-1);
    });

    it('should handle invalid navigation gracefully', () => {
      const params1 = createMockBoxParams('1');
      store.dispatch(addHistoryEntry({
        params: params1,
        action: 'Create box',
        actionType: 'create',
      }));

      // Try to navigate to invalid indices
      store.dispatch(navigateToEntry({ index: -1 }));
      store.dispatch(navigateToEntry({ index: 100 }));
      store.dispatch(navigateToEntry({ entryId: 'non-existent' }));

      const state = store.getState().enhancedHistory;
      expect(state.currentIndex).toBe(0); // Should remain unchanged
    });

    it('should handle branch operations on non-existent branches', () => {
      store.dispatch(switchBranch('non-existent-branch'));
      store.dispatch({ type: 'enhancedHistory/deleteBranch', payload: 'non-existent-branch' });

      const state = store.getState().enhancedHistory;
      expect(state.currentBranchId).toBe('main');
      expect(state.branches).toHaveLength(1);
    });
  });
});