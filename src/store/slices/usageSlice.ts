import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { UsageStats, RateLimitInfo } from '@/types/boxParams';

interface UsageState {
  stats: UsageStats;
  rateLimit: RateLimitInfo | null;
  alerts: {
    showCostAlert: boolean;
    showRateLimitAlert: boolean;
    monthlyBudget: number;
    dailyImageLimit: number;
  };
  history: Array<{
    date: Date;
    operation: 'image_analysis' | 'refinement';
    tokens: number;
    cost: number;
  }>;
}

const initialState: UsageState = {
  stats: {
    imagesAnalyzed: 0,
    refinementsProcessed: 0,
    tokensUsed: 0,
    costEstimate: 0,
    resetDate: new Date(),
  },
  rateLimit: null,
  alerts: {
    showCostAlert: false,
    showRateLimitAlert: false,
    monthlyBudget: 50, // Default $50/month budget
    dailyImageLimit: 20, // Default 20 images/day limit
  },
  history: [],
};

const usageSlice = createSlice({
  name: 'usage',
  initialState,
  reducers: {
    // Update usage statistics
    updateUsageStats: (state, action: PayloadAction<Partial<UsageStats>>) => {
      state.stats = { ...state.stats, ...action.payload };
    },

    // Update rate limit information
    updateRateLimit: (state, action: PayloadAction<RateLimitInfo>) => {
      state.rateLimit = action.payload;

      // Check if we need to show rate limit alert
      if (action.payload.remaining <= 5) {
        state.alerts.showRateLimitAlert = true;
      }
    },

    // Record API usage
    recordUsage: (state, action: PayloadAction<{
      operation: 'image_analysis' | 'refinement';
      tokens: number;
      cost: number;
    }>) => {
      const { operation, tokens, cost } = action.payload;

      // Update stats
      if (operation === 'image_analysis') {
        state.stats.imagesAnalyzed += 1;
      } else {
        state.stats.refinementsProcessed += 1;
      }

      state.stats.tokensUsed += tokens;
      state.stats.costEstimate += cost;

      // Add to history
      state.history.push({
        date: new Date(),
        operation,
        tokens,
        cost,
      });

      // Check cost alert
      if (state.stats.costEstimate >= state.alerts.monthlyBudget * 0.8) {
        state.alerts.showCostAlert = true;
      }

      // Check daily image limit
      const today = new Date().toDateString();
      const todayAnalyses = state.history.filter(
        h => h.date.toDateString() === today && h.operation === 'image_analysis'
      ).length;

      if (todayAnalyses >= state.alerts.dailyImageLimit) {
        state.alerts.showRateLimitAlert = true;
      }
    },

    // Set budget limits
    setBudgetLimits: (state, action: PayloadAction<{
      monthlyBudget?: number;
      dailyImageLimit?: number;
    }>) => {
      if (action.payload.monthlyBudget !== undefined) {
        state.alerts.monthlyBudget = action.payload.monthlyBudget;
      }
      if (action.payload.dailyImageLimit !== undefined) {
        state.alerts.dailyImageLimit = action.payload.dailyImageLimit;
      }
    },

    // Dismiss alerts
    dismissCostAlert: (state) => {
      state.alerts.showCostAlert = false;
    },

    dismissRateLimitAlert: (state) => {
      state.alerts.showRateLimitAlert = false;
    },

    // Reset usage for new period
    resetUsage: (state) => {
      state.stats = {
        imagesAnalyzed: 0,
        refinementsProcessed: 0,
        tokensUsed: 0,
        costEstimate: 0,
        resetDate: new Date(),
      };
      state.history = [];
      state.alerts.showCostAlert = false;
      state.alerts.showRateLimitAlert = false;
    },

    // Clean old history entries (keep last 30 days)
    cleanHistory: (state) => {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      state.history = state.history.filter(
        h => new Date(h.date) > thirtyDaysAgo
      );
    },

    // Get usage summary for period
    getUsageSummary: (state, action: PayloadAction<{ days: number }>) => {
      const { days } = action.payload;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);

      const periodHistory = state.history.filter(
        h => new Date(h.date) > cutoffDate
      );

      return {
        totalOperations: periodHistory.length,
        totalTokens: periodHistory.reduce((sum, h) => sum + h.tokens, 0),
        totalCost: periodHistory.reduce((sum, h) => sum + h.cost, 0),
        imageAnalyses: periodHistory.filter(h => h.operation === 'image_analysis').length,
        refinements: periodHistory.filter(h => h.operation === 'refinement').length,
      };
    },
  },
});

export const {
  updateUsageStats,
  updateRateLimit,
  recordUsage,
  setBudgetLimits,
  dismissCostAlert,
  dismissRateLimitAlert,
  resetUsage,
  cleanHistory,
  getUsageSummary,
} = usageSlice.actions;

export default usageSlice.reducer;