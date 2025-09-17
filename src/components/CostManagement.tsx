import React, { useState, useCallback, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useGetUsageQuery, useGetRateLimitQuery } from '@/store/api/claudeApiService';
import {
  setBudgetLimits,
  dismissCostAlert,
  dismissRateLimitAlert,
  resetUsage,
} from '@/store/slices/usageSlice';
import { addNotification } from '@/store/slices/uiSlice';
import './CostManagement.css';

interface CostManagementProps {
  showDetailed?: boolean;
}

export const CostManagement: React.FC<CostManagementProps> = ({
  showDetailed = false,
}) => {
  const dispatch = useAppDispatch();
  const { stats, alerts, history } = useAppSelector(state => state.usage);
  const { data: usageData, refetch: refetchUsage } = useGetUsageQuery();
  const { data: rateLimitData, refetch: refetchRateLimit } = useGetRateLimitQuery();

  const [showSettings, setShowSettings] = useState(false);
  const [tempBudget, setTempBudget] = useState(alerts.monthlyBudget);
  const [tempImageLimit, setTempImageLimit] = useState(alerts.dailyImageLimit);

  useEffect(() => {
    // Refresh usage data every 30 seconds
    const interval = setInterval(() => {
      refetchUsage();
      refetchRateLimit();
    }, 30000);

    return () => clearInterval(interval);
  }, [refetchUsage, refetchRateLimit]);

  const handleSaveSettings = useCallback(() => {
    dispatch(setBudgetLimits({
      monthlyBudget: tempBudget,
      dailyImageLimit: tempImageLimit,
    }));

    dispatch(addNotification({
      type: 'success',
      title: 'Settings Saved',
      message: 'Your cost management settings have been updated',
      autoHide: true,
    }));

    setShowSettings(false);
  }, [tempBudget, tempImageLimit, dispatch]);

  const handleResetUsage = useCallback(() => {
    if (window.confirm('Are you sure you want to reset usage statistics? This cannot be undone.')) {
      dispatch(resetUsage());
      dispatch(addNotification({
        type: 'info',
        title: 'Usage Reset',
        message: 'Usage statistics have been reset',
        autoHide: true,
      }));
    }
  }, [dispatch]);

  const getBudgetUsagePercentage = (): number => {
    return (stats.costEstimate / alerts.monthlyBudget) * 100;
  };

  const getDailyImageUsage = (): { used: number; percentage: number } => {
    const today = new Date().toDateString();
    const todayCount = history.filter(
      h => h.date.toDateString() === today && h.operation === 'image_analysis'
    ).length;

    return {
      used: todayCount,
      percentage: (todayCount / alerts.dailyImageLimit) * 100,
    };
  };

  const getUsageTrend = (): { label: string; value: number; color: string }[] => {
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toDateString();

      const dayHistory = history.filter(h => h.date.toDateString() === dateStr);
      const cost = dayHistory.reduce((sum, h) => sum + h.cost, 0);

      last7Days.push({
        label: date.toLocaleDateString('en-US', { weekday: 'short' }),
        value: cost,
        color: cost > alerts.monthlyBudget / 30 ? '#ef4444' : '#3b82f6',
      });
    }

    return last7Days;
  };

  const budgetPercentage = getBudgetUsagePercentage();
  const dailyImageUsage = getDailyImageUsage();
  const usageTrend = getUsageTrend();

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 3,
    }).format(amount);
  };

  const getRateLimitStatus = () => {
    if (!rateLimitData) return null;

    const percentage = ((rateLimitData.limit - rateLimitData.remaining) / rateLimitData.limit) * 100;
    const resetTime = new Date(rateLimitData.resetTime);
    const timeUntilReset = resetTime.getTime() - Date.now();
    const hoursUntilReset = Math.max(0, Math.ceil(timeUntilReset / (1000 * 60 * 60)));

    return {
      percentage,
      remaining: rateLimitData.remaining,
      total: rateLimitData.limit,
      resetInHours: hoursUntilReset,
      isNearLimit: percentage > 80,
    };
  };

  const rateLimitStatus = getRateLimitStatus();

  return (
    <div className={`cost-management ${showDetailed ? 'detailed' : 'compact'}`}>
      {/* Cost Alerts */}
      {alerts.showCostAlert && (
        <div className="cost-alert">
          <div className="alert-content">
            <span className="alert-icon">⚠️</span>
            <div>
              <strong>Budget Alert</strong>
              <p>You've used {budgetPercentage.toFixed(0)}% of your monthly budget</p>
            </div>
          </div>
          <button
            className="dismiss-button"
            onClick={() => dispatch(dismissCostAlert())}
          >
            ×
          </button>
        </div>
      )}

      {alerts.showRateLimitAlert && (
        <div className="rate-limit-alert">
          <div className="alert-content">
            <span className="alert-icon">🚫</span>
            <div>
              <strong>Rate Limit Warning</strong>
              <p>You're approaching your daily usage limits</p>
            </div>
          </div>
          <button
            className="dismiss-button"
            onClick={() => dispatch(dismissRateLimitAlert())}
          >
            ×
          </button>
        </div>
      )}

      {/* Quick Overview */}
      <div className="overview-section">
        <div className="metric-card">
          <div className="metric-header">
            <h4>Monthly Cost</h4>
            <span className="metric-value">{formatCurrency(stats.costEstimate)}</span>
          </div>
          <div className="progress-bar">
            <div
              className={`progress-fill ${budgetPercentage > 80 ? 'warning' : ''}`}
              style={{ width: `${Math.min(budgetPercentage, 100)}%` }}
            />
          </div>
          <p className="metric-subtitle">
            {formatCurrency(alerts.monthlyBudget - stats.costEstimate)} remaining
          </p>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <h4>Daily Images</h4>
            <span className="metric-value">{dailyImageUsage.used}</span>
          </div>
          <div className="progress-bar">
            <div
              className={`progress-fill ${dailyImageUsage.percentage > 80 ? 'warning' : ''}`}
              style={{ width: `${Math.min(dailyImageUsage.percentage, 100)}%` }}
            />
          </div>
          <p className="metric-subtitle">
            {alerts.dailyImageLimit - dailyImageUsage.used} remaining today
          </p>
        </div>

        {rateLimitStatus && (
          <div className="metric-card">
            <div className="metric-header">
              <h4>API Rate Limit</h4>
              <span className="metric-value">{rateLimitStatus.remaining}</span>
            </div>
            <div className="progress-bar">
              <div
                className={`progress-fill ${rateLimitStatus.isNearLimit ? 'warning' : ''}`}
                style={{ width: `${rateLimitStatus.percentage}%` }}
              />
            </div>
            <p className="metric-subtitle">
              Resets in {rateLimitStatus.resetInHours}h
            </p>
          </div>
        )}
      </div>

      {showDetailed && (
        <>
          {/* Usage Statistics */}
          <div className="stats-section">
            <div className="section-header">
              <h3>Usage Statistics</h3>
              <button
                className="settings-button"
                onClick={() => setShowSettings(!showSettings)}
              >
                ⚙️ Settings
              </button>
            </div>

            <div className="stats-grid">
              <div className="stat-item">
                <span className="stat-label">Images Analyzed</span>
                <span className="stat-value">{stats.imagesAnalyzed}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Refinements</span>
                <span className="stat-value">{stats.refinementsProcessed}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Tokens Used</span>
                <span className="stat-value">{stats.tokensUsed.toLocaleString()}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Total Operations</span>
                <span className="stat-value">{stats.imagesAnalyzed + stats.refinementsProcessed}</span>
              </div>
            </div>
          </div>

          {/* Usage Trend */}
          <div className="trend-section">
            <h3>7-Day Cost Trend</h3>
            <div className="trend-chart">
              {usageTrend.map((day, index) => (
                <div key={index} className="trend-bar-container">
                  <div
                    className="trend-bar"
                    style={{
                      height: `${Math.max(day.value * 1000, 2)}px`,
                      backgroundColor: day.color,
                    }}
                  />
                  <span className="trend-label">{day.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Settings Panel */}
          {showSettings && (
            <div className="settings-panel">
              <h3>Cost Management Settings</h3>
              <div className="settings-form">
                <div className="form-group">
                  <label htmlFor="monthly-budget">Monthly Budget ($)</label>
                  <input
                    id="monthly-budget"
                    type="number"
                    min="1"
                    max="1000"
                    step="1"
                    value={tempBudget}
                    onChange={(e) => setTempBudget(parseFloat(e.target.value) || 0)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="daily-limit">Daily Image Limit</label>
                  <input
                    id="daily-limit"
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    value={tempImageLimit}
                    onChange={(e) => setTempImageLimit(parseInt(e.target.value) || 0)}
                  />
                </div>

                <div className="settings-actions">
                  <button
                    className="secondary-button"
                    onClick={() => setShowSettings(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="primary-button"
                    onClick={handleSaveSettings}
                  >
                    Save Settings
                  </button>
                </div>
              </div>

              <div className="danger-zone">
                <h4>Danger Zone</h4>
                <button
                  className="danger-button"
                  onClick={handleResetUsage}
                >
                  Reset All Usage Statistics
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default CostManagement;