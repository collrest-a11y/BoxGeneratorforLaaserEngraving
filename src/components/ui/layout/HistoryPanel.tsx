import React, { useCallback, useMemo } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import {
  undo,
  redo,
  goToHistoryEntry,
  clearHistory,
  configureHistory,
  selectCanUndo,
  selectCanRedo,
  selectHasUnsavedChanges,
  selectHistorySummary,
  selectRecentActions,
} from '@/store/slices/historySlice';
import { loadBoxParams } from '@/store/slices/boxParamsSlice';
import { addNotification } from '@/store/slices/uiSlice';
import Button from '../controls/Button';
import NumberInput from '../controls/NumberInput';

interface HistoryPanelProps {
  className?: string;
  compact?: boolean;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  className = '',
  compact = false,
}) => {
  const dispatch = useAppDispatch();

  // History state
  const history = useAppSelector(state => state.history);
  const canUndo = useAppSelector(selectCanUndo);
  const canRedo = useAppSelector(selectCanRedo);
  const hasUnsavedChanges = useAppSelector(selectHasUnsavedChanges);
  const historySummary = useAppSelector(selectHistorySummary);
  const recentActions = useAppSelector(state => selectRecentActions(state, compact ? 5 : 15));

  // Handle undo/redo with keyboard shortcuts
  const handleUndo = useCallback(() => {
    if (canUndo) {
      dispatch(undo());
      const newCurrentEntry = history.entries[history.currentIndex - 1];
      if (newCurrentEntry) {
        dispatch(loadBoxParams(newCurrentEntry.params));
        dispatch(addNotification({
          type: 'info',
          title: 'Undone',
          message: `Undid: ${newCurrentEntry.action}`,
          autoHide: true,
        }));
      }
    }
  }, [dispatch, canUndo, history]);

  const handleRedo = useCallback(() => {
    if (canRedo) {
      dispatch(redo());
      const newCurrentEntry = history.entries[history.currentIndex + 1];
      if (newCurrentEntry) {
        dispatch(loadBoxParams(newCurrentEntry.params));
        dispatch(addNotification({
          type: 'info',
          title: 'Redone',
          message: `Redid: ${newCurrentEntry.action}`,
          autoHide: true,
        }));
      }
    }
  }, [dispatch, canRedo, history]);

  // Handle jumping to specific history entry
  const handleGoToEntry = useCallback((index: number) => {
    dispatch(goToHistoryEntry(index));
    const entry = history.entries[index];
    if (entry) {
      dispatch(loadBoxParams(entry.params));
      dispatch(addNotification({
        type: 'info',
        title: 'History Navigation',
        message: `Jumped to: ${entry.action}`,
        autoHide: true,
      }));
    }
  }, [dispatch, history.entries]);

  // Handle clear history
  const handleClearHistory = useCallback(() => {
    if (window.confirm('Are you sure you want to clear all history? This cannot be undone.')) {
      dispatch(clearHistory());
      dispatch(addNotification({
        type: 'warning',
        title: 'History Cleared',
        message: 'All history entries have been removed',
        autoHide: true,
      }));
    }
  }, [dispatch]);

  // Handle configuration changes
  const handleConfigChange = useCallback((config: { maxEntries?: number; autoSaveInterval?: number }) => {
    dispatch(configureHistory(config));
    dispatch(addNotification({
      type: 'success',
      title: 'History Settings Updated',
      message: 'History configuration has been updated',
      autoHide: true,
    }));
  }, [dispatch]);

  // Format time ago
  const formatTimeAgo = useCallback((date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }, []);

  // Get action type icon
  const getActionIcon = useCallback((actionType: string) => {
    switch (actionType) {
      case 'create': return '✨';
      case 'update': return '✏️';
      case 'apply_template': return '📋';
      case 'ai_suggestion': return '🤖';
      case 'manual': return '👤';
      default: return '📝';
    }
  }, []);

  return (
    <div className={`history-panel ${className} ${compact ? 'compact' : ''}`}>
      <div className="history-panel__header">
        <h3>History</h3>

        <div className="history-controls">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            leftIcon="↶"
          >
            {!compact && 'Undo'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            leftIcon="↷"
          >
            {!compact && 'Redo'}
          </Button>
        </div>
      </div>

      <div className="history-panel__content">
        {/* History Summary */}
        <div className="history-summary">
          <div className="summary-stats">
            <span className="stat">
              <strong>{historySummary.currentPosition}</strong> of {historySummary.totalEntries}
            </span>
            {hasUnsavedChanges && (
              <span className="unsaved-indicator" title="Unsaved changes">
                ●
              </span>
            )}
          </div>

          {historySummary.lastAction && (
            <div className="last-action">
              <span className="action-label">Current:</span>
              <span className="action-text">{historySummary.lastAction}</span>
            </div>
          )}
        </div>

        {/* History List */}
        <div className="history-list">
          {recentActions.length === 0 ? (
            <div className="no-history">
              <span className="no-history-icon">📝</span>
              <p>No history yet</p>
              <p>Make changes to see them here</p>
            </div>
          ) : (
            <ul className="history-entries">
              {recentActions.map((entry, displayIndex) => {
                const actualIndex = history.entries.indexOf(entry);
                const isCurrent = actualIndex === history.currentIndex;
                const isPast = actualIndex < history.currentIndex;

                return (
                  <li
                    key={entry.id}
                    className={`history-entry ${isCurrent ? 'current' : ''} ${isPast ? 'past' : 'future'}`}
                  >
                    <button
                      type="button"
                      className="history-entry-button"
                      onClick={() => handleGoToEntry(actualIndex)}
                      disabled={isCurrent}
                    >
                      <div className="entry-main">
                        <span className="entry-icon" aria-hidden="true">
                          {getActionIcon(entry.actionType)}
                        </span>
                        <div className="entry-content">
                          <span className="entry-action">{entry.action}</span>
                          {!compact && (
                            <span className="entry-time">
                              {formatTimeAgo(entry.timestamp)}
                            </span>
                          )}
                        </div>
                      </div>

                      {isCurrent && (
                        <span className="current-indicator" aria-label="Current state">
                          ◀
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* History Actions */}
        {!compact && (
          <div className="history-actions">
            {history.entries.length > 0 && (
              <Button
                variant="tertiary"
                size="sm"
                onClick={handleClearHistory}
                className="clear-history-btn"
              >
                Clear History
              </Button>
            )}
          </div>
        )}

        {/* History Settings */}
        {!compact && (
          <details className="history-settings">
            <summary>History Settings</summary>

            <div className="settings-content">
              <NumberInput
                id="max-entries"
                label="Max History Entries"
                value={history.maxEntries}
                onChange={(value) => handleConfigChange({ maxEntries: value })}
                min={10}
                max={200}
                step={10}
                helpText="Maximum number of history entries to keep"
              />

              <NumberInput
                id="auto-save-interval"
                label="Auto-save Interval"
                value={history.autoSaveInterval}
                onChange={(value) => handleConfigChange({ autoSaveInterval: value })}
                min={1}
                max={60}
                step={1}
                unit="minutes"
                helpText="How often to automatically save (when implemented)"
              />

              <div className="setting-info">
                <p><strong>Current Status:</strong></p>
                <ul>
                  <li>Recording: {history.isRecording ? 'On' : 'Off'}</li>
                  <li>Entries: {history.entries.length} / {history.maxEntries}</li>
                  <li>Memory usage: ~{(JSON.stringify(history.entries).length / 1024).toFixed(1)} KB</li>
                </ul>
              </div>
            </div>
          </details>
        )}
      </div>
    </div>
  );
};

export default HistoryPanel;