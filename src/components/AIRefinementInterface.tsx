import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useRefineDesignMutation } from '@/store/api/claudeApiService';
import {
  setRefining,
  setRefinementPrompt,
  addNotification,
} from '@/store/slices/uiSlice';
import { applyAISuggestions } from '@/store/slices/boxParamsSlice';
import { recordUsage } from '@/store/slices/usageSlice';
import type { AIRefinementRequest, AIRefinementResponse } from '@/types/boxParams';
import { mapError, createErrorNotification } from '@/services/errorHandler';
import './AIRefinementInterface.css';

interface AIRefinementInterfaceProps {
  onRefinementComplete?: (response: AIRefinementResponse) => void;
}

export const AIRefinementInterface: React.FC<AIRefinementInterfaceProps> = ({
  onRefinementComplete,
}) => {
  const dispatch = useAppDispatch();
  const { isRefining, refinementPrompt } = useAppSelector(state => state.ui);
  const { current: currentBoxParams } = useAppSelector(state => state.boxParams);

  const [refineDesign, { isLoading: isRefineLoading }] = useRefineDesignMutation();

  const [refinementType, setRefinementType] = useState<'dimension' | 'material' | 'joint' | 'engraving' | 'general'>('general');
  const [refinementHistory, setRefinementHistory] = useState<Array<{
    id: string;
    prompt: string;
    response: AIRefinementResponse;
    timestamp: Date;
    applied: boolean;
  }>>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [currentRefinement, setCurrentRefinement] = useState<AIRefinementResponse | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    dispatch(setRefining(isRefineLoading));
  }, [isRefineLoading, dispatch]);

  // Suggested refinement prompts
  const refinementSuggestions = {
    dimension: [
      "Make the box 20% larger",
      "Adjust proportions to be more square",
      "Reduce height by half",
      "Make it suitable for storing books",
    ],
    material: [
      "Use thinner material for easier cutting",
      "Optimize for 3mm plywood",
      "Adjust for acrylic material properties",
      "Account for cardboard flexibility",
    ],
    joint: [
      "Use simpler finger joints",
      "Make joints stronger for heavy contents",
      "Optimize for laser kerf compensation",
      "Add living hinges for flexibility",
    ],
    engraving: [
      "Add space for a logo on the lid",
      "Include decorative patterns on sides",
      "Reserve area for personalization",
      "Add functional markings or labels",
    ],
    general: [
      "Make it more suitable for beginners",
      "Optimize for faster cutting time",
      "Add more decorative elements",
      "Simplify the design for easier assembly",
    ],
  };

  const handleRefinementSubmit = useCallback(async () => {
    if (!currentBoxParams || !refinementPrompt.trim()) return;

    try {
      const request: AIRefinementRequest = {
        currentParams: currentBoxParams,
        userFeedback: refinementPrompt.trim(),
        refinementType,
      };

      const response = await refineDesign(request).unwrap();

      // Record usage statistics
      if (response.usage) {
        dispatch(recordUsage({
          operation: 'refinement',
          tokens: response.usage.tokens,
          cost: response.usage.cost,
        }));
      }

      setCurrentRefinement(response.data);

      // Add to history
      const historyEntry = {
        id: crypto.randomUUID(),
        prompt: refinementPrompt,
        response: response.data,
        timestamp: new Date(),
        applied: false,
      };
      setRefinementHistory(prev => [historyEntry, ...prev]);

      dispatch(addNotification({
        type: 'success',
        title: 'Refinement Complete',
        message: `AI has suggested ${response.data.appliedChanges.length} improvements based on your feedback`,
        autoHide: true,
      }));

      onRefinementComplete?.(response.data);
    } catch (error) {
      const apiError = mapError(error);
      const notification = createErrorNotification(apiError);

      dispatch(addNotification({
        type: notification.type as any,
        title: notification.title,
        message: notification.message,
        autoHide: notification.autoHide,
      }));
    }
  }, [currentBoxParams, refinementPrompt, refinementType, refineDesign, dispatch, onRefinementComplete]);

  const handleApplyRefinement = useCallback((refinement: AIRefinementResponse) => {
    if (!currentBoxParams) return;

    dispatch(applyAISuggestions(refinement.refinedParams));

    // Update history to mark as applied
    setRefinementHistory(prev =>
      prev.map(entry =>
        entry.response === refinement
          ? { ...entry, applied: true }
          : entry
      )
    );

    setCurrentRefinement(null);

    dispatch(addNotification({
      type: 'success',
      title: 'Refinement Applied',
      message: 'Your box design has been updated with the AI suggestions',
      autoHide: true,
    }));
  }, [currentBoxParams, dispatch]);

  const handleSuggestionClick = useCallback((suggestion: string) => {
    dispatch(setRefinementPrompt(suggestion));
    textareaRef.current?.focus();
  }, [dispatch]);

  const handlePromptChange = useCallback((value: string) => {
    dispatch(setRefinementPrompt(value));
  }, [dispatch]);

  const getConfidenceColor = (confidence: number): string => {
    if (confidence >= 0.8) return '#10b981';
    if (confidence >= 0.6) return '#f59e0b';
    return '#ef4444';
  };

  const getRefinementTypeIcon = (type: string): string => {
    switch (type) {
      case 'dimension': return '📏';
      case 'material': return '🪵';
      case 'joint': return '🔗';
      case 'engraving': return '✨';
      default: return '🎯';
    }
  };

  if (!currentBoxParams) {
    return (
      <div className="refinement-interface disabled">
        <div className="no-design-message">
          <h3>No Design to Refine</h3>
          <p>Create or load a box design first, then return here to refine it with AI assistance.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-refinement-interface">
      <div className="refinement-header">
        <h2>AI Design Refinement</h2>
        <p>Describe how you'd like to improve your current box design</p>
      </div>

      <div className="refinement-input-section">
        <div className="refinement-type-selector">
          <label>Refinement Focus:</label>
          <select
            value={refinementType}
            onChange={(e) => setRefinementType(e.target.value as any)}
          >
            <option value="general">General improvements</option>
            <option value="dimension">Dimensions & size</option>
            <option value="material">Material properties</option>
            <option value="joint">Joints & connections</option>
            <option value="engraving">Engravings & decoration</option>
          </select>
        </div>

        <div className="refinement-prompt">
          <label htmlFor="refinement-input">Your Refinement Request:</label>
          <textarea
            ref={textareaRef}
            id="refinement-input"
            value={refinementPrompt}
            onChange={(e) => handlePromptChange(e.target.value)}
            placeholder="Describe what you'd like to change or improve..."
            rows={4}
            disabled={isRefining}
          />

          <div className="prompt-actions">
            <button
              className="primary-button"
              onClick={handleRefinementSubmit}
              disabled={!refinementPrompt.trim() || isRefining}
            >
              {isRefining ? 'Refining...' : 'Get AI Suggestions'}
            </button>
            {refinementPrompt && (
              <button
                className="secondary-button"
                onClick={() => handlePromptChange('')}
                disabled={isRefining}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Refinement Suggestions */}
        <div className="refinement-suggestions">
          <h4>Quick Suggestions:</h4>
          <div className="suggestions-grid">
            {refinementSuggestions[refinementType].map((suggestion, index) => (
              <button
                key={index}
                className="suggestion-button"
                onClick={() => handleSuggestionClick(suggestion)}
                disabled={isRefining}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Current Refinement Result */}
      {currentRefinement && (
        <div className="current-refinement">
          <div className="refinement-result-header">
            <h3>AI Refinement Suggestions</h3>
            <div className="confidence-indicator">
              <span>Confidence: </span>
              <span
                className="confidence-badge"
                style={{ backgroundColor: getConfidenceColor(currentRefinement.confidence) }}
              >
                {(currentRefinement.confidence * 100).toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="refinement-explanation">
            <h4>Explanation:</h4>
            <p>{currentRefinement.explanation}</p>
          </div>

          <div className="applied-changes">
            <h4>Proposed Changes:</h4>
            <ul>
              {currentRefinement.appliedChanges.map((change, index) => (
                <li key={index}>{change}</li>
              ))}
            </ul>
          </div>

          <div className="refinement-actions">
            <button
              className="secondary-button"
              onClick={() => setCurrentRefinement(null)}
            >
              Dismiss
            </button>
            <button
              className="primary-button"
              onClick={() => handleApplyRefinement(currentRefinement)}
            >
              Apply Changes
            </button>
          </div>
        </div>
      )}

      {/* Refinement History */}
      <div className="refinement-history-section">
        <div className="history-header">
          <h3>Refinement History</h3>
          <button
            className="toggle-button"
            onClick={() => setShowHistory(!showHistory)}
          >
            {showHistory ? 'Hide' : 'Show'} History ({refinementHistory.length})
          </button>
        </div>

        {showHistory && (
          <div className="history-list">
            {refinementHistory.length === 0 ? (
              <p className="no-history">No refinement history yet</p>
            ) : (
              refinementHistory.map((entry) => (
                <div key={entry.id} className={`history-item ${entry.applied ? 'applied' : ''}`}>
                  <div className="history-header">
                    <div className="history-prompt">
                      <span className="refinement-type-icon">
                        {getRefinementTypeIcon(refinementType)}
                      </span>
                      <span className="prompt-text">"{entry.prompt}"</span>
                    </div>
                    <div className="history-meta">
                      <span className="timestamp">
                        {entry.timestamp.toLocaleTimeString()}
                      </span>
                      {entry.applied && <span className="applied-badge">Applied</span>}
                    </div>
                  </div>
                  <div className="history-explanation">
                    {entry.response.explanation}
                  </div>
                  {!entry.applied && (
                    <button
                      className="apply-history-button"
                      onClick={() => handleApplyRefinement(entry.response)}
                    >
                      Apply This Refinement
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AIRefinementInterface;