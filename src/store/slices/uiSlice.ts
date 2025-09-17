import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface UIState {
  // Image upload state
  isImageUploadOpen: boolean;
  uploadProgress: number;
  imagePreview: string | null;

  // AI analysis state
  isAnalyzing: boolean;
  analysisProgress: number;
  showAnalysisResults: boolean;

  // Refinement state
  isRefining: boolean;
  refinementPrompt: string;
  showRefinementHistory: boolean;

  // Sidebar and panel states
  sidebarCollapsed: boolean;
  activePanel: 'design' | 'analysis' | 'refinement' | 'export' | null;

  // Modal states
  showValidationErrors: boolean;
  showCostWarning: boolean;
  showRateLimitWarning: boolean;

  // Notifications
  notifications: Array<{
    id: string;
    type: 'info' | 'success' | 'warning' | 'error';
    title: string;
    message: string;
    timestamp: Date;
    autoHide: boolean;
  }>;

  // Loading states
  loadingStates: {
    [key: string]: boolean;
  };
}

const initialState: UIState = {
  isImageUploadOpen: false,
  uploadProgress: 0,
  imagePreview: null,
  isAnalyzing: false,
  analysisProgress: 0,
  showAnalysisResults: false,
  isRefining: false,
  refinementPrompt: '',
  showRefinementHistory: false,
  sidebarCollapsed: false,
  activePanel: 'design',
  showValidationErrors: false,
  showCostWarning: false,
  showRateLimitWarning: false,
  notifications: [],
  loadingStates: {},
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    // Image upload actions
    setImageUploadOpen: (state, action: PayloadAction<boolean>) => {
      state.isImageUploadOpen = action.payload;
      if (!action.payload) {
        state.uploadProgress = 0;
        state.imagePreview = null;
      }
    },

    setUploadProgress: (state, action: PayloadAction<number>) => {
      state.uploadProgress = action.payload;
    },

    setImagePreview: (state, action: PayloadAction<string | null>) => {
      state.imagePreview = action.payload;
    },

    // AI analysis actions
    setAnalyzing: (state, action: PayloadAction<boolean>) => {
      state.isAnalyzing = action.payload;
      if (!action.payload) {
        state.analysisProgress = 0;
      }
    },

    setAnalysisProgress: (state, action: PayloadAction<number>) => {
      state.analysisProgress = action.payload;
    },

    setShowAnalysisResults: (state, action: PayloadAction<boolean>) => {
      state.showAnalysisResults = action.payload;
    },

    // Refinement actions
    setRefining: (state, action: PayloadAction<boolean>) => {
      state.isRefining = action.payload;
    },

    setRefinementPrompt: (state, action: PayloadAction<string>) => {
      state.refinementPrompt = action.payload;
    },

    setShowRefinementHistory: (state, action: PayloadAction<boolean>) => {
      state.showRefinementHistory = action.payload;
    },

    // Layout actions
    setSidebarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.sidebarCollapsed = action.payload;
    },

    setActivePanel: (state, action: PayloadAction<UIState['activePanel']>) => {
      state.activePanel = action.payload;
    },

    // Modal actions
    setShowValidationErrors: (state, action: PayloadAction<boolean>) => {
      state.showValidationErrors = action.payload;
    },

    setShowCostWarning: (state, action: PayloadAction<boolean>) => {
      state.showCostWarning = action.payload;
    },

    setShowRateLimitWarning: (state, action: PayloadAction<boolean>) => {
      state.showRateLimitWarning = action.payload;
    },

    // Notification actions
    addNotification: (state, action: PayloadAction<Omit<UIState['notifications'][0], 'id' | 'timestamp'>>) => {
      const notification = {
        ...action.payload,
        id: crypto.randomUUID(),
        timestamp: new Date(),
      };
      state.notifications.push(notification);
    },

    removeNotification: (state, action: PayloadAction<string>) => {
      state.notifications = state.notifications.filter(n => n.id !== action.payload);
    },

    clearNotifications: (state) => {
      state.notifications = [];
    },

    // Loading state actions
    setLoadingState: (state, action: PayloadAction<{ key: string; loading: boolean }>) => {
      const { key, loading } = action.payload;
      state.loadingStates[key] = loading;
    },

    clearLoadingStates: (state) => {
      state.loadingStates = {};
    },

    // Reset UI state
    resetUI: (state) => {
      Object.assign(state, initialState);
    },
  },
});

export const {
  setImageUploadOpen,
  setUploadProgress,
  setImagePreview,
  setAnalyzing,
  setAnalysisProgress,
  setShowAnalysisResults,
  setRefining,
  setRefinementPrompt,
  setShowRefinementHistory,
  setSidebarCollapsed,
  setActivePanel,
  setShowValidationErrors,
  setShowCostWarning,
  setShowRateLimitWarning,
  addNotification,
  removeNotification,
  clearNotifications,
  setLoadingState,
  clearLoadingStates,
  resetUI,
} = uiSlice.actions;

export default uiSlice.reducer;