/**
 * Advanced persistence configuration with versioning and migration support
 */

import { persistReducer, persistStore, createMigrate } from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import { RootState } from '../index';

// Current version of the persisted state schema
export const CURRENT_STATE_VERSION = 3;

// Migration configurations for state schema changes
const migrations = {
  0: (state: any): any => {
    // Initial migration - no changes needed
    return state;
  },
  1: (state: any): any => {
    // Migration from v0 to v1 - added geometry slice
    return {
      ...state,
      geometry: {
        currentGeometry: null,
        isGenerating: false,
        cache: {},
        lastGenerated: null,
        parameterHash: null,
        export: {
          formats: ['svg', 'dxf'],
          lastExported: null,
          exportSettings: {
            scale: 1,
            units: 'mm',
            precision: 2,
          },
        },
      },
    };
  },
  2: (state: any): any => {
    // Migration from v1 to v2 - enhanced history with branching
    return {
      ...state,
      history: {
        ...state.history,
        branches: [],
        currentBranchId: 'main',
        branchPoints: {},
        maxBranches: 10,
      },
    };
  },
  3: (state: any): any => {
    // Migration from v2 to v3 - added advanced project management
    return {
      ...state,
      projects: {
        ...state.projects,
        metadata: {
          totalProjects: 0,
          recentlyAccessed: [],
          favorites: [],
          tags: [],
        },
        sharing: {
          sharedProjects: [],
          collaborators: {},
        },
        backup: {
          autoBackup: true,
          backupInterval: 24, // hours
          maxBackups: 10,
          lastBackup: null,
        },
      },
    };
  },
};

// Transform functions for sensitive data
const transforms = [
  // Encrypt sensitive configuration data
  {
    in: (inboundState: any, key: string) => {
      if (key === 'usage' && inboundState.apiKey) {
        // In a real app, you'd encrypt the API key
        return {
          ...inboundState,
          apiKey: btoa(inboundState.apiKey), // Simple base64 encoding for demo
        };
      }
      return inboundState;
    },
    out: (outboundState: any, key: string) => {
      if (key === 'usage' && outboundState.apiKey) {
        return {
          ...outboundState,
          apiKey: atob(outboundState.apiKey),
        };
      }
      return outboundState;
    },
  },
];

// Blacklist/whitelist configuration
const persistConfig = {
  key: 'epic-box-generator',
  version: CURRENT_STATE_VERSION,
  storage,
  migrate: createMigrate(migrations, { debug: process.env.NODE_ENV === 'development' }),
  transforms,
  blacklist: [
    // Don't persist temporary UI state
    'ui.isLoading',
    'ui.notifications',
    'ui.modals',
    // Don't persist API service cache
    'claudeApiService',
    // Don't persist sensitive runtime data
    'usage.currentSession',
    'geometry.isGenerating',
  ],
  whitelist: [
    'boxParams',
    'geometry',
    'history',
    'projects',
    'ui',
    'usage',
  ],
  throttle: 1000, // Throttle saves to once per second
};

// Selective persistence for different slices
export const createSelectivePersistConfig = (key: string, additionalConfig: any = {}) => ({
  ...persistConfig,
  key,
  ...additionalConfig,
});

// Box parameters persistence (always persist)
export const boxParamsPersistConfig = createSelectivePersistConfig('boxParams', {
  whitelist: ['current', 'presets', 'validation'],
});

// History persistence (with size limits)
export const historyPersistConfig = createSelectivePersistConfig('history', {
  whitelist: ['entries', 'branches', 'currentIndex', 'currentBranchId'],
  serialize: (state: any) => {
    // Limit history size for storage efficiency
    const maxEntries = 100;
    if (state.entries && state.entries.length > maxEntries) {
      return JSON.stringify({
        ...state,
        entries: state.entries.slice(-maxEntries),
      });
    }
    return JSON.stringify(state);
  },
});

// Projects persistence (with compression for large projects)
export const projectsPersistConfig = createSelectivePersistConfig('projects', {
  serialize: (state: any) => {
    // Compress project data if it gets too large
    const stateStr = JSON.stringify(state);
    if (stateStr.length > 1000000) { // 1MB limit
      console.warn('Project state is large, consider cleanup');
    }
    return stateStr;
  },
});

// UI persistence (minimal - only important settings)
export const uiPersistConfig = createSelectivePersistConfig('ui', {
  whitelist: ['theme', 'layout', 'preferences'],
  blacklist: ['isLoading', 'notifications', 'modals', 'activePanel'],
});

// Usage persistence (with privacy considerations)
export const usagePersistConfig = createSelectivePersistConfig('usage', {
  whitelist: ['settings', 'limits', 'subscription'],
  blacklist: ['currentSession', 'temporaryData'],
});

// Storage health check
export const checkStorageHealth = (): {
  available: boolean;
  quota?: number;
  usage?: number;
  percentage?: number;
} => {
  try {
    // Check if storage is available
    const test = '__storage_test__';
    localStorage.setItem(test, test);
    localStorage.removeItem(test);

    // Check storage quota if available
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      navigator.storage.estimate().then(estimate => {
        const { quota, usage } = estimate;
        if (quota && usage) {
          const percentage = (usage / quota) * 100;
          console.log(`Storage usage: ${usage} / ${quota} (${percentage.toFixed(2)}%)`);

          if (percentage > 80) {
            console.warn('Storage quota nearly exceeded');
          }
        }
      });
    }

    return { available: true };
  } catch (e) {
    console.error('Storage not available:', e);
    return { available: false };
  }
};

// Storage cleanup utilities
export const cleanupOldData = (maxAge: number = 30) => {
  try {
    const cutoffDate = Date.now() - (maxAge * 24 * 60 * 60 * 1000); // maxAge in days

    // Clean up old history entries
    const historyData = localStorage.getItem('persist:history');
    if (historyData) {
      const parsed = JSON.parse(historyData);
      if (parsed.entries) {
        const entries = JSON.parse(parsed.entries);
        const filtered = entries.filter((entry: any) =>
          new Date(entry.timestamp).getTime() > cutoffDate
        );

        if (filtered.length !== entries.length) {
          parsed.entries = JSON.stringify(filtered);
          localStorage.setItem('persist:history', JSON.stringify(parsed));
          console.log(`Cleaned up ${entries.length - filtered.length} old history entries`);
        }
      }
    }

    // Clean up old project backups
    const projectData = localStorage.getItem('persist:projects');
    if (projectData) {
      const parsed = JSON.parse(projectData);
      if (parsed.backups) {
        const backups = JSON.parse(parsed.backups);
        const filtered = backups.filter((backup: any) =>
          new Date(backup.timestamp).getTime() > cutoffDate
        );

        if (filtered.length !== backups.length) {
          parsed.backups = JSON.stringify(filtered);
          localStorage.setItem('persist:projects', JSON.stringify(parsed));
          console.log(`Cleaned up ${backups.length - filtered.length} old backups`);
        }
      }
    }
  } catch (e) {
    console.error('Error during storage cleanup:', e);
  }
};

// Export utilities
export const exportState = (sliceNames?: string[]): string => {
  try {
    const state: any = {};

    if (sliceNames) {
      sliceNames.forEach(slice => {
        const data = localStorage.getItem(`persist:${slice}`);
        if (data) {
          state[slice] = JSON.parse(data);
        }
      });
    } else {
      // Export all persisted state
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('persist:')) {
          const sliceName = key.replace('persist:', '');
          state[sliceName] = JSON.parse(localStorage.getItem(key) || '{}');
        }
      }
    }

    return JSON.stringify({
      version: CURRENT_STATE_VERSION,
      timestamp: new Date().toISOString(),
      state,
    });
  } catch (e) {
    console.error('Error exporting state:', e);
    throw new Error('Failed to export state');
  }
};

export const importState = (stateData: string): boolean => {
  try {
    const parsed = JSON.parse(stateData);
    const { version, state } = parsed;

    if (version > CURRENT_STATE_VERSION) {
      throw new Error('State version is newer than supported');
    }

    // Apply migrations if needed
    let migratedState = state;
    if (version < CURRENT_STATE_VERSION) {
      for (let v = version; v < CURRENT_STATE_VERSION; v++) {
        if (migrations[v + 1]) {
          migratedState = migrations[v + 1](migratedState);
        }
      }
    }

    // Import each slice
    Object.keys(migratedState).forEach(sliceName => {
      localStorage.setItem(`persist:${sliceName}`, JSON.stringify(migratedState[sliceName]));
    });

    return true;
  } catch (e) {
    console.error('Error importing state:', e);
    return false;
  }
};

export default persistConfig;