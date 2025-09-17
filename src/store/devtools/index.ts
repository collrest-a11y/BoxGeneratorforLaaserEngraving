/**
 * Development and debugging tools for state management
 */

import { createSlice, PayloadAction, Middleware, MiddlewareAPI, Dispatch, AnyAction } from '@reduxjs/toolkit';
import type { RootState } from '../index';

// DevTools state interface
interface DevToolsState {
  isEnabled: boolean;
  logging: LoggingConfig;
  inspector: InspectorState;
  timeTravel: TimeTravelState;
  actionReplay: ActionReplayState;
  stateSnapshot: StateSnapshotState;
  performance: DevPerformanceState;
  automation: AutomationState;
}

interface LoggingConfig {
  enabled: boolean;
  level: 'error' | 'warn' | 'info' | 'debug' | 'trace';
  categories: string[];
  maxLogSize: number;
  persistLogs: boolean;
  actionFilters: string[];
  stateFilters: string[];
}

interface InspectorState {
  selectedPath: string[];
  expandedPaths: Set<string>;
  searchQuery: string;
  filterType: 'all' | 'primitive' | 'object' | 'array' | 'function';
  showHidden: boolean;
  highlightChanges: boolean;
  watchedPaths: WatchedPath[];
}

interface WatchedPath {
  id: string;
  path: string;
  condition?: string;
  alertOnChange: boolean;
  history: PathChangeHistory[];
}

interface PathChangeHistory {
  timestamp: Date;
  oldValue: any;
  newValue: any;
  action: string;
}

interface TimeTravelState {
  isActive: boolean;
  currentIndex: number;
  snapshots: StateSnapshot[];
  autoSnapshot: boolean;
  snapshotInterval: number;
  maxSnapshots: number;
}

interface StateSnapshot {
  id: string;
  timestamp: Date;
  state: any;
  action: string;
  description?: string;
  tags: string[];
}

interface ActionReplayState {
  recordings: ActionRecording[];
  currentRecording: ActionRecording | null;
  isRecording: boolean;
  isReplaying: boolean;
  replaySpeed: number;
  replayOptions: ReplayOptions;
}

interface ActionRecording {
  id: string;
  name: string;
  startTime: Date;
  endTime?: Date;
  actions: RecordedAction[];
  metadata: RecordingMetadata;
}

interface RecordedAction {
  type: string;
  payload: any;
  timestamp: Date;
  state: any;
  duration: number;
}

interface RecordingMetadata {
  description?: string;
  tags: string[];
  environment: string;
  userAgent: string;
  sessionId: string;
}

interface ReplayOptions {
  skipNonUserActions: boolean;
  pauseOnErrors: boolean;
  validateState: boolean;
  speed: 'real-time' | 'fast' | 'slow' | 'step';
}

interface StateSnapshotState {
  snapshots: NamedSnapshot[];
  currentComparison: SnapshotComparison | null;
  autoSnapshot: boolean;
  triggers: SnapshotTrigger[];
}

interface NamedSnapshot {
  id: string;
  name: string;
  timestamp: Date;
  state: any;
  description?: string;
  tags: string[];
}

interface SnapshotComparison {
  before: NamedSnapshot;
  after: NamedSnapshot;
  differences: StateDifference[];
}

interface StateDifference {
  path: string;
  type: 'added' | 'removed' | 'changed';
  oldValue?: any;
  newValue?: any;
}

interface SnapshotTrigger {
  id: string;
  name: string;
  condition: string;
  action: 'snapshot' | 'log' | 'alert';
  enabled: boolean;
}

interface DevPerformanceState {
  monitoring: boolean;
  benchmarks: PerformanceBenchmark[];
  currentBenchmark: PerformanceBenchmark | null;
  thresholds: PerformanceThresholds;
}

interface PerformanceBenchmark {
  id: string;
  name: string;
  startTime: Date;
  endTime?: Date;
  measurements: PerformanceMeasurement[];
  summary?: BenchmarkSummary;
}

interface PerformanceMeasurement {
  action: string;
  duration: number;
  timestamp: Date;
  memoryBefore: number;
  memoryAfter: number;
}

interface BenchmarkSummary {
  totalActions: number;
  averageDuration: number;
  slowestAction: string;
  memoryGrowth: number;
  recommendations: string[];
}

interface PerformanceThresholds {
  actionDuration: number;
  memoryGrowth: number;
  stateSize: number;
  renderTime: number;
}

interface AutomationState {
  enabled: boolean;
  scripts: AutomationScript[];
  activeScript: AutomationScript | null;
  scheduler: SchedulerState;
}

interface AutomationScript {
  id: string;
  name: string;
  description: string;
  actions: ScriptAction[];
  triggers: ScriptTrigger[];
  enabled: boolean;
  lastRun?: Date;
  runCount: number;
}

interface ScriptAction {
  type: 'dispatch' | 'wait' | 'assert' | 'log' | 'snapshot';
  config: any;
  delay?: number;
}

interface ScriptTrigger {
  type: 'action' | 'state_change' | 'time' | 'manual';
  config: any;
}

interface SchedulerState {
  jobs: ScheduledJob[];
  isRunning: boolean;
}

interface ScheduledJob {
  id: string;
  scriptId: string;
  schedule: string; // cron expression
  nextRun: Date;
  lastRun?: Date;
  enabled: boolean;
}

const initialState: DevToolsState = {
  isEnabled: process.env.NODE_ENV === 'development',
  logging: {
    enabled: true,
    level: 'info',
    categories: ['actions', 'state', 'performance'],
    maxLogSize: 1000,
    persistLogs: false,
    actionFilters: [],
    stateFilters: [],
  },
  inspector: {
    selectedPath: [],
    expandedPaths: new Set(),
    searchQuery: '',
    filterType: 'all',
    showHidden: false,
    highlightChanges: true,
    watchedPaths: [],
  },
  timeTravel: {
    isActive: false,
    currentIndex: -1,
    snapshots: [],
    autoSnapshot: true,
    snapshotInterval: 10000, // 10 seconds
    maxSnapshots: 50,
  },
  actionReplay: {
    recordings: [],
    currentRecording: null,
    isRecording: false,
    isReplaying: false,
    replaySpeed: 1,
    replayOptions: {
      skipNonUserActions: false,
      pauseOnErrors: true,
      validateState: true,
      speed: 'real-time',
    },
  },
  stateSnapshot: {
    snapshots: [],
    currentComparison: null,
    autoSnapshot: false,
    triggers: [],
  },
  performance: {
    monitoring: false,
    benchmarks: [],
    currentBenchmark: null,
    thresholds: {
      actionDuration: 100,
      memoryGrowth: 1024 * 1024,
      stateSize: 5 * 1024 * 1024,
      renderTime: 16,
    },
  },
  automation: {
    enabled: false,
    scripts: [],
    activeScript: null,
    scheduler: {
      jobs: [],
      isRunning: false,
    },
  },
};

const devToolsSlice = createSlice({
  name: 'devTools',
  initialState,
  reducers: {
    // General DevTools
    toggleDevTools: (state) => {
      state.isEnabled = !state.isEnabled;
    },

    // Logging
    updateLoggingConfig: (state, action: PayloadAction<Partial<LoggingConfig>>) => {
      Object.assign(state.logging, action.payload);
    },

    addActionFilter: (state, action: PayloadAction<string>) => {
      if (!state.logging.actionFilters.includes(action.payload)) {
        state.logging.actionFilters.push(action.payload);
      }
    },

    removeActionFilter: (state, action: PayloadAction<string>) => {
      state.logging.actionFilters = state.logging.actionFilters.filter(
        filter => filter !== action.payload
      );
    },

    // Inspector
    updateInspectorState: (state, action: PayloadAction<Partial<InspectorState>>) => {
      Object.assign(state.inspector, action.payload);
    },

    selectPath: (state, action: PayloadAction<string[]>) => {
      state.inspector.selectedPath = action.payload;
    },

    togglePathExpansion: (state, action: PayloadAction<string>) => {
      const path = action.payload;
      if (state.inspector.expandedPaths.has(path)) {
        state.inspector.expandedPaths.delete(path);
      } else {
        state.inspector.expandedPaths.add(path);
      }
    },

    addWatchedPath: (state, action: PayloadAction<{
      path: string;
      condition?: string;
      alertOnChange?: boolean;
    }>) => {
      const { path, condition, alertOnChange = true } = action.payload;
      state.inspector.watchedPaths.push({
        id: `watch_${Date.now()}`,
        path,
        condition,
        alertOnChange,
        history: [],
      });
    },

    removeWatchedPath: (state, action: PayloadAction<string>) => {
      state.inspector.watchedPaths = state.inspector.watchedPaths.filter(
        watch => watch.id !== action.payload
      );
    },

    updateWatchedPath: (state, action: PayloadAction<{
      id: string;
      oldValue: any;
      newValue: any;
      action: string;
    }>) => {
      const { id, oldValue, newValue, action } = action.payload;
      const watch = state.inspector.watchedPaths.find(w => w.id === id);

      if (watch) {
        watch.history.push({
          timestamp: new Date(),
          oldValue,
          newValue,
          action,
        });

        // Keep only recent history
        if (watch.history.length > 20) {
          watch.history = watch.history.slice(-10);
        }
      }
    },

    // Time Travel
    toggleTimeTravel: (state) => {
      state.timeTravel.isActive = !state.timeTravel.isActive;
    },

    addSnapshot: (state, action: PayloadAction<{
      state: any;
      action: string;
      description?: string;
      tags?: string[];
    }>) => {
      const { state: stateData, action: actionName, description, tags = [] } = action.payload;

      const snapshot: StateSnapshot = {
        id: `snapshot_${Date.now()}`,
        timestamp: new Date(),
        state: stateData,
        action: actionName,
        description,
        tags,
      };

      state.timeTravel.snapshots.push(snapshot);

      // Maintain snapshot limit
      if (state.timeTravel.snapshots.length > state.timeTravel.maxSnapshots) {
        state.timeTravel.snapshots = state.timeTravel.snapshots.slice(-state.timeTravel.maxSnapshots);
      }

      state.timeTravel.currentIndex = state.timeTravel.snapshots.length - 1;
    },

    navigateToSnapshot: (state, action: PayloadAction<number>) => {
      const index = action.payload;
      if (index >= 0 && index < state.timeTravel.snapshots.length) {
        state.timeTravel.currentIndex = index;
      }
    },

    // Action Replay
    startRecording: (state, action: PayloadAction<{
      name: string;
      description?: string;
      tags?: string[];
    }>) => {
      const { name, description, tags = [] } = action.payload;

      state.actionReplay.currentRecording = {
        id: `recording_${Date.now()}`,
        name,
        startTime: new Date(),
        actions: [],
        metadata: {
          description,
          tags,
          environment: process.env.NODE_ENV || 'development',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
          sessionId: `session_${Date.now()}`,
        },
      };

      state.actionReplay.isRecording = true;
    },

    stopRecording: (state) => {
      if (state.actionReplay.currentRecording) {
        state.actionReplay.currentRecording.endTime = new Date();
        state.actionReplay.recordings.push(state.actionReplay.currentRecording);
        state.actionReplay.currentRecording = null;
      }

      state.actionReplay.isRecording = false;
    },

    addRecordedAction: (state, action: PayloadAction<{
      type: string;
      payload: any;
      state: any;
      duration: number;
    }>) => {
      if (state.actionReplay.currentRecording) {
        state.actionReplay.currentRecording.actions.push({
          ...action.payload,
          timestamp: new Date(),
        });
      }
    },

    startReplay: (state, action: PayloadAction<{
      recordingId: string;
      options?: Partial<ReplayOptions>;
    }>) => {
      const { recordingId, options } = action.payload;
      const recording = state.actionReplay.recordings.find(r => r.id === recordingId);

      if (recording) {
        state.actionReplay.isReplaying = true;
        if (options) {
          Object.assign(state.actionReplay.replayOptions, options);
        }
      }
    },

    stopReplay: (state) => {
      state.actionReplay.isReplaying = false;
    },

    // State Snapshots
    createNamedSnapshot: (state, action: PayloadAction<{
      name: string;
      state: any;
      description?: string;
      tags?: string[];
    }>) => {
      const { name, state: stateData, description, tags = [] } = action.payload;

      state.stateSnapshot.snapshots.push({
        id: `named_snapshot_${Date.now()}`,
        name,
        timestamp: new Date(),
        state: stateData,
        description,
        tags,
      });
    },

    compareSnapshots: (state, action: PayloadAction<{
      beforeId: string;
      afterId: string;
    }>) => {
      const { beforeId, afterId } = action.payload;
      const before = state.stateSnapshot.snapshots.find(s => s.id === beforeId);
      const after = state.stateSnapshot.snapshots.find(s => s.id === afterId);

      if (before && after) {
        const differences = generateStateDifferences(before.state, after.state);
        state.stateSnapshot.currentComparison = {
          before,
          after,
          differences,
        };
      }
    },

    // Performance Benchmarks
    startBenchmark: (state, action: PayloadAction<{
      name: string;
    }>) => {
      const { name } = action.payload;

      state.performance.currentBenchmark = {
        id: `benchmark_${Date.now()}`,
        name,
        startTime: new Date(),
        measurements: [],
      };

      state.performance.monitoring = true;
    },

    stopBenchmark: (state) => {
      if (state.performance.currentBenchmark) {
        state.performance.currentBenchmark.endTime = new Date();
        state.performance.currentBenchmark.summary = generateBenchmarkSummary(
          state.performance.currentBenchmark
        );

        state.performance.benchmarks.push(state.performance.currentBenchmark);
        state.performance.currentBenchmark = null;
      }

      state.performance.monitoring = false;
    },

    addPerformanceMeasurement: (state, action: PayloadAction<PerformanceMeasurement>) => {
      if (state.performance.currentBenchmark) {
        state.performance.currentBenchmark.measurements.push(action.payload);
      }
    },

    // Automation
    addScript: (state, action: PayloadAction<Omit<AutomationScript, 'id' | 'runCount' | 'lastRun'>>) => {
      state.automation.scripts.push({
        ...action.payload,
        id: `script_${Date.now()}`,
        runCount: 0,
      });
    },

    updateScript: (state, action: PayloadAction<{
      id: string;
      updates: Partial<AutomationScript>;
    }>) => {
      const { id, updates } = action.payload;
      const script = state.automation.scripts.find(s => s.id === id);

      if (script) {
        Object.assign(script, updates);
      }
    },

    runScript: (state, action: PayloadAction<string>) => {
      const script = state.automation.scripts.find(s => s.id === action.payload);

      if (script) {
        script.lastRun = new Date();
        script.runCount++;
        state.automation.activeScript = script;
      }
    },

    scheduleJob: (state, action: PayloadAction<Omit<ScheduledJob, 'id'>>) => {
      state.automation.scheduler.jobs.push({
        ...action.payload,
        id: `job_${Date.now()}`,
      });
    },
  },
});

// DevTools middleware
export const devToolsMiddleware: Middleware<{}, RootState> =
  (api: MiddlewareAPI<Dispatch<AnyAction>, RootState>) =>
  (next: Dispatch<AnyAction>) =>
  (action: AnyAction) => {
    const state = api.getState();

    if (!state.devTools?.isEnabled) {
      return next(action);
    }

    const startTime = performance.now();
    const prevState = api.getState();

    // Log action if enabled
    if (state.devTools.logging.enabled && shouldLogAction(action, state.devTools.logging)) {
      console.group(`🎯 Action: ${action.type}`);
      console.log('Payload:', action.payload);
      console.log('Previous State:', prevState);
    }

    const result = next(action);

    const endTime = performance.now();
    const newState = api.getState();
    const duration = endTime - startTime;

    // Continue logging
    if (state.devTools.logging.enabled && shouldLogAction(action, state.devTools.logging)) {
      console.log('New State:', newState);
      console.log(`Duration: ${duration.toFixed(2)}ms`);
      console.groupEnd();
    }

    // Record action if recording
    if (state.devTools.actionReplay.isRecording) {
      api.dispatch(devToolsSlice.actions.addRecordedAction({
        type: action.type,
        payload: action.payload,
        state: newState,
        duration,
      }));
    }

    // Add snapshot if auto-snapshot enabled
    if (state.devTools.timeTravel.autoSnapshot) {
      api.dispatch(devToolsSlice.actions.addSnapshot({
        state: newState,
        action: action.type,
        tags: ['auto'],
      }));
    }

    // Performance measurement
    if (state.devTools.performance.monitoring) {
      const memoryBefore = getMemoryUsage();
      const memoryAfter = getMemoryUsage();

      api.dispatch(devToolsSlice.actions.addPerformanceMeasurement({
        action: action.type,
        duration,
        timestamp: new Date(),
        memoryBefore,
        memoryAfter,
      }));
    }

    // Check watched paths
    state.devTools.inspector.watchedPaths.forEach(watch => {
      const oldValue = getValueAtPath(prevState, watch.path);
      const newValue = getValueAtPath(newState, watch.path);

      if (!dequal(oldValue, newValue)) {
        api.dispatch(devToolsSlice.actions.updateWatchedPath({
          id: watch.id,
          oldValue,
          newValue,
          action: action.type,
        }));

        if (watch.alertOnChange) {
          console.warn(`🔍 Watched path changed: ${watch.path}`, {
            oldValue,
            newValue,
            action: action.type,
          });
        }
      }
    });

    return result;
  };

// Helper functions
function shouldLogAction(action: AnyAction, config: LoggingConfig): boolean {
  if (config.actionFilters.length > 0) {
    return config.actionFilters.some(filter => action.type.includes(filter));
  }

  // Don't log devTools actions to prevent noise
  return !action.type.startsWith('devTools/');
}

function getValueAtPath(obj: any, path: string): any {
  return path.split('.').reduce((current, key) => {
    return current && typeof current === 'object' ? current[key] : undefined;
  }, obj);
}

function generateStateDifferences(before: any, after: any, path = ''): StateDifference[] {
  const differences: StateDifference[] = [];

  const beforeKeys = Object.keys(before || {});
  const afterKeys = Object.keys(after || {});
  const allKeys = new Set([...beforeKeys, ...afterKeys]);

  allKeys.forEach(key => {
    const currentPath = path ? `${path}.${key}` : key;
    const beforeValue = before?.[key];
    const afterValue = after?.[key];

    if (!(key in (before || {}))) {
      differences.push({
        path: currentPath,
        type: 'added',
        newValue: afterValue,
      });
    } else if (!(key in (after || {}))) {
      differences.push({
        path: currentPath,
        type: 'removed',
        oldValue: beforeValue,
      });
    } else if (!dequal(beforeValue, afterValue)) {
      if (typeof beforeValue === 'object' && typeof afterValue === 'object') {
        differences.push(...generateStateDifferences(beforeValue, afterValue, currentPath));
      } else {
        differences.push({
          path: currentPath,
          type: 'changed',
          oldValue: beforeValue,
          newValue: afterValue,
        });
      }
    }
  });

  return differences;
}

function generateBenchmarkSummary(benchmark: PerformanceBenchmark): BenchmarkSummary {
  const { measurements } = benchmark;

  if (measurements.length === 0) {
    return {
      totalActions: 0,
      averageDuration: 0,
      slowestAction: '',
      memoryGrowth: 0,
      recommendations: [],
    };
  }

  const totalActions = measurements.length;
  const averageDuration = measurements.reduce((sum, m) => sum + m.duration, 0) / totalActions;
  const slowestMeasurement = measurements.reduce((max, m) =>
    m.duration > max.duration ? m : max
  );
  const memoryGrowth = measurements[measurements.length - 1].memoryAfter - measurements[0].memoryBefore;

  const recommendations: string[] = [];

  if (averageDuration > 50) {
    recommendations.push('Consider optimizing action performance');
  }

  if (memoryGrowth > 1024 * 1024) {
    recommendations.push('Memory usage increased significantly');
  }

  const slowActions = measurements.filter(m => m.duration > averageDuration * 2);
  if (slowActions.length > totalActions * 0.1) {
    recommendations.push('Many slow actions detected');
  }

  return {
    totalActions,
    averageDuration,
    slowestAction: slowestMeasurement.action,
    memoryGrowth,
    recommendations,
  };
}

function getMemoryUsage(): number {
  if (typeof window !== 'undefined' && 'performance' in window && 'memory' in window.performance) {
    return (window.performance as any).memory?.usedJSHeapSize || 0;
  }
  return 0;
}

// Export utilities for browser console
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  (window as any).devTools = {
    takeSnapshot: (name: string, description?: string) => {
      return devToolsSlice.actions.createNamedSnapshot({
        name,
        state: (window as any).store?.getState(),
        description,
        tags: ['manual'],
      });
    },
    startRecording: (name: string) => {
      return devToolsSlice.actions.startRecording({ name });
    },
    stopRecording: () => {
      return devToolsSlice.actions.stopRecording();
    },
    startBenchmark: (name: string) => {
      return devToolsSlice.actions.startBenchmark({ name });
    },
    stopBenchmark: () => {
      return devToolsSlice.actions.stopBenchmark();
    },
  };
}

// Import dequal for deep equality checking
import { dequal } from 'dequal';

export const devToolsActions = devToolsSlice.actions;
export const devToolsReducer = devToolsSlice.reducer;

// Selectors
export const selectDevToolsEnabled = (state: { devTools: DevToolsState }) =>
  state.devTools.isEnabled;

export const selectInspectorState = (state: { devTools: DevToolsState }) =>
  state.devTools.inspector;

export const selectTimeTravelState = (state: { devTools: DevToolsState }) =>
  state.devTools.timeTravel;

export const selectActionReplayState = (state: { devTools: DevToolsState }) =>
  state.devTools.actionReplay;

export const selectPerformanceState = (state: { devTools: DevToolsState }) =>
  state.devTools.performance;

export const selectAutomationState = (state: { devTools: DevToolsState }) =>
  state.devTools.automation;