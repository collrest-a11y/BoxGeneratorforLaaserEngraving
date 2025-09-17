/**
 * Enhanced history slice with branching undo/redo and advanced state management
 */

import { createSlice, PayloadAction, nanoid } from '@reduxjs/toolkit';
import { dequal } from 'dequal';
import type { BoxParams } from '@/types/boxParams';

// Enhanced history entry with metadata
interface HistoryEntry {
  id: string;
  params: BoxParams;
  timestamp: Date;
  action: string;
  actionType: 'create' | 'update' | 'apply_template' | 'ai_suggestion' | 'manual' | 'batch' | 'import';
  parentId?: string; // For branching
  branchId: string;
  metadata: {
    userAction: boolean;
    batchId?: string;
    significance: 'minor' | 'major' | 'critical';
    tags: string[];
    description?: string;
  };
}

// Branch information
interface HistoryBranch {
  id: string;
  name: string;
  createdAt: Date;
  parentEntryId: string;
  description?: string;
  color?: string;
  isActive: boolean;
}

// Branch point for navigation
interface BranchPoint {
  entryId: string;
  branches: string[]; // Branch IDs that start from this point
  timestamp: Date;
}

interface EnhancedHistoryState {
  entries: HistoryEntry[];
  branches: HistoryBranch[];
  currentIndex: number;
  currentBranchId: string;
  branchPoints: Record<string, BranchPoint>;

  // Configuration
  maxEntries: number;
  maxBranches: number;
  isRecording: boolean;
  compressOldEntries: boolean;

  // Auto-save and persistence
  lastSaved: number;
  autoSaveInterval: number;
  lastAutoSave: Date | null;

  // Performance optimization
  compressionThreshold: number;
  indexCache: Record<string, number>;

  // Metadata and analytics
  sessionStats: {
    actionsThisSession: number;
    undoCount: number;
    redoCount: number;
    branchesCreated: number;
    sessionStartTime: Date;
  };

  // Debugging
  debugMode: boolean;
  actionLog: Array<{
    action: string;
    timestamp: Date;
    duration: number;
    stateSize: number;
  }>;
}

const initialState: EnhancedHistoryState = {
  entries: [],
  branches: [
    {
      id: 'main',
      name: 'Main',
      createdAt: new Date(),
      parentEntryId: '',
      description: 'Primary development branch',
      color: '#0066cc',
      isActive: true,
    }
  ],
  currentIndex: -1,
  currentBranchId: 'main',
  branchPoints: {},

  maxEntries: 500,
  maxBranches: 20,
  isRecording: true,
  compressOldEntries: true,

  lastSaved: -1,
  autoSaveInterval: 5,
  lastAutoSave: null,

  compressionThreshold: 100,
  indexCache: {},

  sessionStats: {
    actionsThisSession: 0,
    undoCount: 0,
    redoCount: 0,
    branchesCreated: 0,
    sessionStartTime: new Date(),
  },

  debugMode: process.env.NODE_ENV === 'development',
  actionLog: [],
};

const enhancedHistorySlice = createSlice({
  name: 'enhancedHistory',
  initialState,
  reducers: {
    // Enhanced entry addition with automatic branching detection
    addHistoryEntry: (state, action: PayloadAction<{
      params: BoxParams;
      action: string;
      actionType: HistoryEntry['actionType'];
      metadata?: Partial<HistoryEntry['metadata']>;
      forceBranch?: boolean;
    }>) => {
      if (!state.isRecording) return;

      const startTime = performance.now();
      const { params, action: actionDescription, actionType, metadata = {}, forceBranch = false } = action.payload;

      // Check if this should create a new branch
      const shouldBranch = forceBranch || detectBranchingCondition(state, params);

      if (shouldBranch && state.currentIndex >= 0) {
        const newBranchId = createNewBranch(state, actionDescription);
        state.currentBranchId = newBranchId;
      }

      // Create new entry
      const newEntry: HistoryEntry = {
        id: nanoid(),
        params: structuredClone(params), // Deep clone with structured cloning
        timestamp: new Date(),
        action: actionDescription,
        actionType,
        branchId: state.currentBranchId,
        metadata: {
          userAction: true,
          significance: determineSignificance(actionType, metadata),
          tags: [],
          ...metadata,
        },
      };

      // Handle branching logic
      if (state.currentIndex < state.entries.length - 1) {
        // We're not at the end - this could create a branch point
        const currentEntry = state.entries[state.currentIndex];
        if (currentEntry && !shouldBranch) {
          // Truncate future entries on current branch
          state.entries = state.entries.filter(entry =>
            entry.branchId !== state.currentBranchId ||
            state.entries.indexOf(entry) <= state.currentIndex
          );
        }
      }

      // Add entry
      state.entries.push(newEntry);
      state.currentIndex = state.entries.length - 1;

      // Update cache
      state.indexCache[newEntry.id] = state.currentIndex;

      // Handle compression
      if (state.compressOldEntries && state.entries.length > state.compressionThreshold) {
        compressOldEntries(state);
      }

      // Update statistics
      state.sessionStats.actionsThisSession++;

      // Log performance
      const endTime = performance.now();
      if (state.debugMode) {
        state.actionLog.push({
          action: actionDescription,
          timestamp: new Date(),
          duration: endTime - startTime,
          stateSize: JSON.stringify(params).length,
        });

        // Keep action log manageable
        if (state.actionLog.length > 100) {
          state.actionLog = state.actionLog.slice(-50);
        }
      }

      // Cleanup if necessary
      maintainHistoryLimits(state);
    },

    // Enhanced navigation with branch awareness
    navigateToEntry: (state, action: PayloadAction<{
      entryId?: string;
      index?: number;
      branchId?: string;
    }>) => {
      const { entryId, index, branchId } = action.payload;

      if (entryId) {
        const entryIndex = state.indexCache[entryId] ?? state.entries.findIndex(e => e.id === entryId);
        if (entryIndex >= 0) {
          const entry = state.entries[entryIndex];
          state.currentIndex = entryIndex;
          state.currentBranchId = entry.branchId;
          updateBranchActivity(state, entry.branchId);
        }
      } else if (index !== undefined) {
        if (index >= 0 && index < state.entries.length) {
          const entry = state.entries[index];
          state.currentIndex = index;
          state.currentBranchId = entry.branchId;
          updateBranchActivity(state, entry.branchId);
        }
      } else if (branchId) {
        // Navigate to latest entry in branch
        const branchEntries = state.entries
          .map((entry, idx) => ({ entry, idx }))
          .filter(({ entry }) => entry.branchId === branchId);

        if (branchEntries.length > 0) {
          const latest = branchEntries[branchEntries.length - 1];
          state.currentIndex = latest.idx;
          state.currentBranchId = branchId;
          updateBranchActivity(state, branchId);
        }
      }
    },

    // Enhanced undo with branch awareness
    undo: (state) => {
      if (state.currentIndex > 0) {
        const currentEntry = state.entries[state.currentIndex];
        const targetIndex = findPreviousInBranch(state, state.currentIndex, state.currentBranchId);

        if (targetIndex >= 0) {
          state.currentIndex = targetIndex;
          state.sessionStats.undoCount++;
        }
      }
    },

    // Enhanced redo with branch awareness
    redo: (state) => {
      const nextIndex = findNextInBranch(state, state.currentIndex, state.currentBranchId);
      if (nextIndex >= 0) {
        state.currentIndex = nextIndex;
        state.sessionStats.redoCount++;
      }
    },

    // Branch management
    createBranch: (state, action: PayloadAction<{
      name: string;
      description?: string;
      color?: string;
      fromEntryId?: string;
    }>) => {
      const { name, description, color, fromEntryId } = action.payload;
      const parentEntryId = fromEntryId || (state.currentIndex >= 0 ? state.entries[state.currentIndex].id : '');

      const newBranch: HistoryBranch = {
        id: nanoid(),
        name,
        createdAt: new Date(),
        parentEntryId,
        description,
        color: color || generateBranchColor(state.branches.length),
        isActive: false,
      };

      state.branches.push(newBranch);
      state.sessionStats.branchesCreated++;

      // Create branch point if it doesn't exist
      if (parentEntryId && !state.branchPoints[parentEntryId]) {
        state.branchPoints[parentEntryId] = {
          entryId: parentEntryId,
          branches: [newBranch.id],
          timestamp: new Date(),
        };
      } else if (parentEntryId && state.branchPoints[parentEntryId]) {
        state.branchPoints[parentEntryId].branches.push(newBranch.id);
      }

      // Switch to new branch
      state.currentBranchId = newBranch.id;
      updateBranchActivity(state, newBranch.id);

      // Maintain branch limits
      if (state.branches.length > state.maxBranches) {
        pruneOldBranches(state);
      }
    },

    switchBranch: (state, action: PayloadAction<string>) => {
      const branchId = action.payload;
      const branch = state.branches.find(b => b.id === branchId);

      if (branch) {
        state.currentBranchId = branchId;
        updateBranchActivity(state, branchId);

        // Navigate to latest entry in this branch
        const branchEntries = state.entries
          .map((entry, idx) => ({ entry, idx }))
          .filter(({ entry }) => entry.branchId === branchId);

        if (branchEntries.length > 0) {
          const latest = branchEntries[branchEntries.length - 1];
          state.currentIndex = latest.idx;
        }
      }
    },

    mergeBranch: (state, action: PayloadAction<{
      sourceBranchId: string;
      targetBranchId: string;
      strategy: 'fast-forward' | 'create-merge-entry';
    }>) => {
      const { sourceBranchId, targetBranchId, strategy } = action.payload;

      if (strategy === 'fast-forward') {
        // Simple merge - update branch IDs
        state.entries.forEach(entry => {
          if (entry.branchId === sourceBranchId) {
            entry.branchId = targetBranchId;
          }
        });

        // Remove merged branch
        state.branches = state.branches.filter(b => b.id !== sourceBranchId);

        if (state.currentBranchId === sourceBranchId) {
          state.currentBranchId = targetBranchId;
        }
      }
      // Note: 'create-merge-entry' strategy would need additional implementation
    },

    deleteBranch: (state, action: PayloadAction<string>) => {
      const branchId = action.payload;

      if (branchId === 'main') return; // Can't delete main branch

      // Remove all entries in this branch
      state.entries = state.entries.filter(entry => entry.branchId !== branchId);

      // Remove branch
      state.branches = state.branches.filter(b => b.id !== branchId);

      // Update branch points
      Object.keys(state.branchPoints).forEach(entryId => {
        const point = state.branchPoints[entryId];
        point.branches = point.branches.filter(id => id !== branchId);

        if (point.branches.length === 0) {
          delete state.branchPoints[entryId];
        }
      });

      // Switch to main if current branch was deleted
      if (state.currentBranchId === branchId) {
        state.currentBranchId = 'main';
        updateBranchActivity(state, 'main');
      }

      // Rebuild index cache
      rebuildIndexCache(state);
    },

    // Advanced operations
    squashEntries: (state, action: PayloadAction<{
      startIndex: number;
      endIndex: number;
      newAction: string;
    }>) => {
      const { startIndex, endIndex, newAction } = action.payload;

      if (startIndex >= 0 && endIndex < state.entries.length && startIndex <= endIndex) {
        const firstEntry = state.entries[startIndex];
        const lastEntry = state.entries[endIndex];

        // Create squashed entry
        const squashedEntry: HistoryEntry = {
          ...lastEntry,
          id: nanoid(),
          action: newAction,
          actionType: 'batch',
          metadata: {
            ...lastEntry.metadata,
            batchId: nanoid(),
            significance: 'major',
            tags: [...lastEntry.metadata.tags, 'squashed'],
          },
        };

        // Replace entries
        state.entries.splice(startIndex, endIndex - startIndex + 1, squashedEntry);

        // Adjust current index
        if (state.currentIndex >= startIndex) {
          state.currentIndex = startIndex;
        }

        // Rebuild cache
        rebuildIndexCache(state);
      }
    },

    // Configuration and optimization
    configureHistory: (state, action: PayloadAction<{
      maxEntries?: number;
      maxBranches?: number;
      autoSaveInterval?: number;
      compressOldEntries?: boolean;
      compressionThreshold?: number;
      debugMode?: boolean;
    }>) => {
      const config = action.payload;

      Object.keys(config).forEach(key => {
        if (config[key as keyof typeof config] !== undefined) {
          (state as any)[key] = config[key as keyof typeof config];
        }
      });

      // Apply new limits immediately
      if (config.maxEntries !== undefined) {
        maintainHistoryLimits(state);
      }

      if (config.maxBranches !== undefined && state.branches.length > config.maxBranches) {
        pruneOldBranches(state);
      }
    },

    // Performance operations
    compressHistory: (state) => {
      compressOldEntries(state);
    },

    rebuildCache: (state) => {
      rebuildIndexCache(state);
    },

    // Debug and analytics
    clearActionLog: (state) => {
      state.actionLog = [];
    },

    resetSessionStats: (state) => {
      state.sessionStats = {
        actionsThisSession: 0,
        undoCount: 0,
        redoCount: 0,
        branchesCreated: 0,
        sessionStartTime: new Date(),
      };
    },

    // Persistence
    markSaved: (state) => {
      state.lastSaved = state.currentIndex;
    },

    updateAutoSave: (state) => {
      state.lastAutoSave = new Date();
    },

    // Batch operations
    startBatch: (state) => {
      state.isRecording = false;
    },

    endBatch: (state, action: PayloadAction<{
      params: BoxParams;
      action: string;
      actionType: HistoryEntry['actionType'];
    }>) => {
      state.isRecording = true;

      // Add the batch result as a single entry
      enhancedHistorySlice.caseReducers.addHistoryEntry(state, {
        type: 'enhancedHistory/addHistoryEntry',
        payload: {
          ...action.payload,
          metadata: {
            batchId: nanoid(),
            significance: 'major' as const,
            tags: ['batch'],
            userAction: true,
          },
        },
      });
    },

    clearHistory: (state) => {
      state.entries = [];
      state.currentIndex = -1;
      state.branches = state.branches.filter(b => b.id === 'main');
      state.currentBranchId = 'main';
      state.branchPoints = {};
      state.indexCache = {};
      state.actionLog = [];
      resetSessionStats(state);
    },
  },
});

// Helper functions
function detectBranchingCondition(state: EnhancedHistoryState, newParams: BoxParams): boolean {
  if (state.currentIndex < 0) return false;

  const currentEntry = state.entries[state.currentIndex];
  if (!currentEntry) return false;

  // Check for significant parameter changes that might warrant a branch
  const currentParams = currentEntry.params;

  // Structural changes that warrant branching
  const structuralChanges = [
    newParams.jointType !== currentParams.jointType,
    newParams.dimensions.width !== currentParams.dimensions.width,
    newParams.dimensions.height !== currentParams.dimensions.height,
    newParams.dimensions.depth !== currentParams.dimensions.depth,
  ];

  return structuralChanges.some(Boolean);
}

function createNewBranch(state: EnhancedHistoryState, description: string): string {
  const newBranchId = nanoid();
  const parentEntryId = state.currentIndex >= 0 ? state.entries[state.currentIndex].id : '';

  const newBranch: HistoryBranch = {
    id: newBranchId,
    name: `Branch ${state.branches.length}`,
    createdAt: new Date(),
    parentEntryId,
    description,
    color: generateBranchColor(state.branches.length),
    isActive: false,
  };

  state.branches.push(newBranch);

  // Create branch point
  if (parentEntryId) {
    if (!state.branchPoints[parentEntryId]) {
      state.branchPoints[parentEntryId] = {
        entryId: parentEntryId,
        branches: [newBranchId],
        timestamp: new Date(),
      };
    } else {
      state.branchPoints[parentEntryId].branches.push(newBranchId);
    }
  }

  state.sessionStats.branchesCreated++;
  return newBranchId;
}

function determineSignificance(
  actionType: HistoryEntry['actionType'],
  metadata: Partial<HistoryEntry['metadata']>
): 'minor' | 'major' | 'critical' {
  if (metadata.significance) return metadata.significance;

  switch (actionType) {
    case 'create':
      return 'critical';
    case 'apply_template':
    case 'ai_suggestion':
    case 'batch':
      return 'major';
    default:
      return 'minor';
  }
}

function updateBranchActivity(state: EnhancedHistoryState, branchId: string): void {
  state.branches.forEach(branch => {
    branch.isActive = branch.id === branchId;
  });
}

function findPreviousInBranch(state: EnhancedHistoryState, currentIndex: number, branchId: string): number {
  for (let i = currentIndex - 1; i >= 0; i--) {
    if (state.entries[i].branchId === branchId) {
      return i;
    }
  }
  return -1;
}

function findNextInBranch(state: EnhancedHistoryState, currentIndex: number, branchId: string): number {
  for (let i = currentIndex + 1; i < state.entries.length; i++) {
    if (state.entries[i].branchId === branchId) {
      return i;
    }
  }
  return -1;
}

function compressOldEntries(state: EnhancedHistoryState): void {
  const compressionPoint = Math.floor(state.entries.length * 0.3); // Compress oldest 30%

  for (let i = 0; i < compressionPoint; i++) {
    const entry = state.entries[i];
    if (entry.metadata.significance === 'minor') {
      // Remove detailed parameter data, keep only essential info
      entry.params = {} as BoxParams; // Clear params for old minor entries
      entry.metadata.tags.push('compressed');
    }
  }
}

function maintainHistoryLimits(state: EnhancedHistoryState): void {
  if (state.entries.length > state.maxEntries) {
    const excess = state.entries.length - state.maxEntries;
    state.entries = state.entries.slice(excess);

    // Adjust indices
    state.currentIndex = Math.max(0, state.currentIndex - excess);
    if (state.lastSaved >= 0) {
      state.lastSaved = Math.max(-1, state.lastSaved - excess);
    }

    // Rebuild cache
    rebuildIndexCache(state);
  }
}

function pruneOldBranches(state: EnhancedHistoryState): void {
  // Keep main branch and most recently used branches
  const activeBranches = state.branches
    .filter(b => b.id === 'main' || b.isActive)
    .concat(
      state.branches
        .filter(b => b.id !== 'main' && !b.isActive)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, state.maxBranches - 1)
    );

  const branchesToRemove = state.branches.filter(b => !activeBranches.includes(b));

  branchesToRemove.forEach(branch => {
    // Remove entries from deleted branches
    state.entries = state.entries.filter(entry => entry.branchId !== branch.id);

    // Update branch points
    Object.keys(state.branchPoints).forEach(entryId => {
      const point = state.branchPoints[entryId];
      point.branches = point.branches.filter(id => id !== branch.id);

      if (point.branches.length === 0) {
        delete state.branchPoints[entryId];
      }
    });
  });

  state.branches = activeBranches;
  rebuildIndexCache(state);
}

function rebuildIndexCache(state: EnhancedHistoryState): void {
  state.indexCache = {};
  state.entries.forEach((entry, index) => {
    state.indexCache[entry.id] = index;
  });
}

function generateBranchColor(index: number): string {
  const colors = [
    '#0066cc', '#ff6600', '#00cc66', '#cc0066', '#6600cc',
    '#cccc00', '#00cccc', '#cc6600', '#0066ff', '#ff0066'
  ];
  return colors[index % colors.length];
}

function resetSessionStats(state: EnhancedHistoryState): void {
  state.sessionStats = {
    actionsThisSession: 0,
    undoCount: 0,
    redoCount: 0,
    branchesCreated: 0,
    sessionStartTime: new Date(),
  };
}

export const {
  addHistoryEntry,
  navigateToEntry,
  undo,
  redo,
  createBranch,
  switchBranch,
  mergeBranch,
  deleteBranch,
  squashEntries,
  configureHistory,
  compressHistory,
  rebuildCache,
  clearActionLog,
  resetSessionStats,
  markSaved,
  updateAutoSave,
  startBatch,
  endBatch,
  clearHistory,
} = enhancedHistorySlice.actions;

export default enhancedHistorySlice.reducer;

// Enhanced selectors
export const selectCurrentEntry = (state: { enhancedHistory: EnhancedHistoryState }): HistoryEntry | null => {
  const { entries, currentIndex } = state.enhancedHistory;
  return currentIndex >= 0 && currentIndex < entries.length ? entries[currentIndex] : null;
};

export const selectCurrentBranch = (state: { enhancedHistory: EnhancedHistoryState }): HistoryBranch | null => {
  const { branches, currentBranchId } = state.enhancedHistory;
  return branches.find(b => b.id === currentBranchId) || null;
};

export const selectBranchEntries = (state: { enhancedHistory: EnhancedHistoryState }, branchId: string): HistoryEntry[] => {
  return state.enhancedHistory.entries.filter(entry => entry.branchId === branchId);
};

export const selectCanUndo = (state: { enhancedHistory: EnhancedHistoryState }): boolean => {
  const { entries, currentIndex, currentBranchId } = state.enhancedHistory;

  for (let i = currentIndex - 1; i >= 0; i--) {
    if (entries[i].branchId === currentBranchId) {
      return true;
    }
  }
  return false;
};

export const selectCanRedo = (state: { enhancedHistory: EnhancedHistoryState }): boolean => {
  const { entries, currentIndex, currentBranchId } = state.enhancedHistory;

  for (let i = currentIndex + 1; i < entries.length; i++) {
    if (entries[i].branchId === currentBranchId) {
      return true;
    }
  }
  return false;
};

export const selectBranchPoints = (state: { enhancedHistory: EnhancedHistoryState }) => {
  return state.enhancedHistory.branchPoints;
};

export const selectHistoryAnalytics = (state: { enhancedHistory: EnhancedHistoryState }) => {
  const { entries, branches, sessionStats, actionLog } = state.enhancedHistory;

  return {
    totalEntries: entries.length,
    totalBranches: branches.length,
    sessionStats,
    averageActionTime: actionLog.length > 0
      ? actionLog.reduce((sum, log) => sum + log.duration, 0) / actionLog.length
      : 0,
    stateComplexity: JSON.stringify(entries).length,
    branchUtilization: branches.map(branch => ({
      id: branch.id,
      name: branch.name,
      entryCount: entries.filter(e => e.branchId === branch.id).length,
      isActive: branch.isActive,
    })),
  };
};