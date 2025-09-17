import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { BoxParams } from '@/types/boxParams';

interface HistoryEntry {
  id: string;
  params: BoxParams;
  timestamp: Date;
  action: string; // Description of what changed
  actionType: 'create' | 'update' | 'apply_template' | 'ai_suggestion' | 'manual';
}

interface HistoryState {
  entries: HistoryEntry[];
  currentIndex: number;
  maxEntries: number;
  isRecording: boolean;
  lastSaved: number; // Index of last saved state
  autoSaveInterval: number; // minutes
  lastAutoSave: Date | null;
}

const initialState: HistoryState = {
  entries: [],
  currentIndex: -1,
  maxEntries: 50,
  isRecording: true,
  lastSaved: -1,
  autoSaveInterval: 5,
  lastAutoSave: null,
};

const historySlice = createSlice({
  name: 'history',
  initialState,
  reducers: {
    // Add a new history entry
    addHistoryEntry: (state, action: PayloadAction<{
      params: BoxParams;
      action: string;
      actionType: HistoryEntry['actionType'];
    }>) => {
      if (!state.isRecording) return;

      const { params, action: actionName, actionType } = action.payload;

      // Create new entry
      const newEntry: HistoryEntry = {
        id: crypto.randomUUID(),
        params: JSON.parse(JSON.stringify(params)), // Deep clone
        timestamp: new Date(),
        action: actionName,
        actionType,
      };

      // Remove any entries after current index (if we're not at the end)
      if (state.currentIndex < state.entries.length - 1) {
        state.entries = state.entries.slice(0, state.currentIndex + 1);
      }

      // Add new entry
      state.entries.push(newEntry);
      state.currentIndex = state.entries.length - 1;

      // Trim history if it exceeds max entries
      if (state.entries.length > state.maxEntries) {
        const excess = state.entries.length - state.maxEntries;
        state.entries = state.entries.slice(excess);
        state.currentIndex = state.entries.length - 1;

        // Adjust lastSaved index
        if (state.lastSaved >= 0) {
          state.lastSaved = Math.max(-1, state.lastSaved - excess);
        }
      }
    },

    // Navigate to specific history entry
    goToHistoryEntry: (state, action: PayloadAction<number>) => {
      const index = action.payload;
      if (index >= 0 && index < state.entries.length) {
        state.currentIndex = index;
      }
    },

    // Undo - go back one step
    undo: (state) => {
      if (state.currentIndex > 0) {
        state.currentIndex--;
      }
    },

    // Redo - go forward one step
    redo: (state) => {
      if (state.currentIndex < state.entries.length - 1) {
        state.currentIndex++;
      }
    },

    // Mark current state as saved
    markSaved: (state) => {
      state.lastSaved = state.currentIndex;
    },

    // Update auto-save timestamp
    updateAutoSave: (state) => {
      state.lastAutoSave = new Date();
    },

    // Clear all history
    clearHistory: (state) => {
      state.entries = [];
      state.currentIndex = -1;
      state.lastSaved = -1;
    },

    // Set recording state
    setRecording: (state, action: PayloadAction<boolean>) => {
      state.isRecording = action.payload;
    },

    // Configure history settings
    configureHistory: (state, action: PayloadAction<{
      maxEntries?: number;
      autoSaveInterval?: number;
    }>) => {
      const { maxEntries, autoSaveInterval } = action.payload;

      if (maxEntries !== undefined) {
        state.maxEntries = maxEntries;

        // Trim existing entries if needed
        if (state.entries.length > maxEntries) {
          const excess = state.entries.length - maxEntries;
          state.entries = state.entries.slice(excess);
          state.currentIndex = Math.min(state.currentIndex, state.entries.length - 1);

          if (state.lastSaved >= 0) {
            state.lastSaved = Math.max(-1, state.lastSaved - excess);
          }
        }
      }

      if (autoSaveInterval !== undefined) {
        state.autoSaveInterval = autoSaveInterval;
      }
    },

    // Batch operations - pause recording
    startBatch: (state) => {
      state.isRecording = false;
    },

    // End batch - resume recording and add single entry
    endBatch: (state, action: PayloadAction<{
      params: BoxParams;
      action: string;
      actionType: HistoryEntry['actionType'];
    }>) => {
      state.isRecording = true;

      // Add the batch result as a single entry
      const { params, action: actionName, actionType } = action.payload;
      const newEntry: HistoryEntry = {
        id: crypto.randomUUID(),
        params: JSON.parse(JSON.stringify(params)),
        timestamp: new Date(),
        action: actionName,
        actionType,
      };

      if (state.currentIndex < state.entries.length - 1) {
        state.entries = state.entries.slice(0, state.currentIndex + 1);
      }

      state.entries.push(newEntry);
      state.currentIndex = state.entries.length - 1;

      if (state.entries.length > state.maxEntries) {
        const excess = state.entries.length - state.maxEntries;
        state.entries = state.entries.slice(excess);
        state.currentIndex = state.entries.length - 1;

        if (state.lastSaved >= 0) {
          state.lastSaved = Math.max(-1, state.lastSaved - excess);
        }
      }
    },

    // Remove specific history entry
    removeHistoryEntry: (state, action: PayloadAction<number>) => {
      const index = action.payload;
      if (index >= 0 && index < state.entries.length) {
        state.entries.splice(index, 1);

        // Adjust current index
        if (state.currentIndex >= index) {
          state.currentIndex = Math.max(0, state.currentIndex - 1);
        }

        // Adjust last saved index
        if (state.lastSaved >= index) {
          state.lastSaved = Math.max(-1, state.lastSaved - 1);
        }

        // If no entries left, reset
        if (state.entries.length === 0) {
          state.currentIndex = -1;
          state.lastSaved = -1;
        }
      }
    },
  },
});

export const {
  addHistoryEntry,
  goToHistoryEntry,
  undo,
  redo,
  markSaved,
  updateAutoSave,
  clearHistory,
  setRecording,
  configureHistory,
  startBatch,
  endBatch,
  removeHistoryEntry,
} = historySlice.actions;

export default historySlice.reducer;

// Selectors
export const selectCurrentEntry = (state: { history: HistoryState }): HistoryEntry | null => {
  const { entries, currentIndex } = state.history;
  return currentIndex >= 0 && currentIndex < entries.length ? entries[currentIndex] : null;
};

export const selectCanUndo = (state: { history: HistoryState }): boolean => {
  return state.history.currentIndex > 0;
};

export const selectCanRedo = (state: { history: HistoryState }): boolean => {
  const { currentIndex, entries } = state.history;
  return currentIndex < entries.length - 1;
};

export const selectHasUnsavedChanges = (state: { history: HistoryState }): boolean => {
  const { currentIndex, lastSaved } = state.history;
  return currentIndex !== lastSaved;
};

export const selectHistorySummary = (state: { history: HistoryState }) => {
  const { entries, currentIndex, lastSaved } = state.history;

  return {
    totalEntries: entries.length,
    currentPosition: currentIndex + 1,
    hasUnsavedChanges: currentIndex !== lastSaved,
    canUndo: currentIndex > 0,
    canRedo: currentIndex < entries.length - 1,
    lastAction: currentIndex >= 0 ? entries[currentIndex]?.action : null,
  };
};

export const selectRecentActions = (state: { history: HistoryState }, limit: number = 10) => {
  const { entries, currentIndex } = state.history;
  const endIndex = Math.min(currentIndex + 1, entries.length);
  const startIndex = Math.max(0, endIndex - limit);

  return entries.slice(startIndex, endIndex).reverse();
};