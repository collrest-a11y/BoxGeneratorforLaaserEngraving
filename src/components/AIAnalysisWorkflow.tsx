import React, { useState, useCallback, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useAnalyzeImageMutation, useGetUsageQuery } from '@/store/api/claudeApiService';
import {
  setAnalyzing,
  setAnalysisProgress,
  setShowAnalysisResults,
  addNotification,
  setImageUploadOpen,
} from '@/store/slices/uiSlice';
import { applyAISuggestions, createBoxParams } from '@/store/slices/boxParamsSlice';
import { recordUsage } from '@/store/slices/usageSlice';
import type { ImageAnalysisRequest, ImageAnalysisResponse, AIInsight } from '@/types/boxParams';
import { mapError, createErrorNotification } from '@/services/errorHandler';
import ImageUpload from './ImageUpload';
import './AIAnalysisWorkflow.css';

interface AIAnalysisWorkflowProps {
  onAnalysisComplete?: (response: ImageAnalysisResponse) => void;
}

export const AIAnalysisWorkflow: React.FC<AIAnalysisWorkflowProps> = ({
  onAnalysisComplete,
}) => {
  const dispatch = useAppDispatch();
  const { isAnalyzing, analysisProgress, showAnalysisResults } = useAppSelector(state => state.ui);
  const { current: currentBoxParams } = useAppSelector(state => state.boxParams);

  const [analyzeImage, { isLoading: isAnalyzeLoading }] = useAnalyzeImageMutation();
  const { data: usageData } = useGetUsageQuery();

  const [analysisResults, setAnalysisResults] = useState<ImageAnalysisResponse | null>(null);
  const [selectedInsights, setSelectedInsights] = useState<Set<number>>(new Set());
  const [processingStage, setProcessingStage] = useState<string>('');

  useEffect(() => {
    if (isAnalyzeLoading) {
      dispatch(setAnalyzing(true));
      simulateProgressStages();
    } else {
      dispatch(setAnalyzing(false));
      dispatch(setAnalysisProgress(0));
    }
  }, [isAnalyzeLoading, dispatch]);

  const simulateProgressStages = useCallback(() => {
    const stages = [
      { progress: 10, stage: 'Uploading image...' },
      { progress: 30, stage: 'Analyzing image content...' },
      { progress: 50, stage: 'Extracting design features...' },
      { progress: 70, stage: 'Generating box parameters...' },
      { progress: 90, stage: 'Finalizing analysis...' },
    ];

    stages.forEach((step, index) => {
      setTimeout(() => {
        dispatch(setAnalysisProgress(step.progress));
        setProcessingStage(step.stage);
      }, index * 1000);
    });
  }, [dispatch]);

  const handleImageAnalyze = useCallback(async (
    imageData: string,
    analysisType: 'sketch' | 'photo' | 'technical_drawing' | 'auto',
    userPrompt?: string
  ) => {
    try {
      const request: ImageAnalysisRequest = {
        imageData,
        analysisType,
        userPrompt,
      };

      const response = await analyzeImage(request).unwrap();

      // Record usage statistics
      if (response.usage) {
        dispatch(recordUsage({
          operation: 'image_analysis',
          tokens: response.usage.tokens,
          cost: response.usage.cost,
        }));
      }

      setAnalysisResults(response.data);
      dispatch(setShowAnalysisResults(true));
      setProcessingStage('Analysis complete!');

      // Select high-confidence insights by default
      const highConfidenceInsights = new Set(
        response.data.insights
          .map((insight, index) => ({ insight, index }))
          .filter(({ insight }) => insight.confidence > 0.7)
          .map(({ index }) => index)
      );
      setSelectedInsights(highConfidenceInsights);

      dispatch(addNotification({
        type: 'success',
        title: 'Analysis Complete',
        message: `Found ${response.data.insights.length} design insights with ${(response.data.confidence * 100).toFixed(0)}% overall confidence`,
        autoHide: true,
      }));

      onAnalysisComplete?.(response.data);
    } catch (error) {
      const apiError = mapError(error);
      const notification = createErrorNotification(apiError);

      dispatch(addNotification({
        type: notification.type as any,
        title: notification.title,
        message: notification.message,
        autoHide: notification.autoHide,
      }));

      setProcessingStage('');
    }
  }, [analyzeImage, dispatch, onAnalysisComplete]);

  const handleApplyInsights = useCallback(() => {
    if (!analysisResults) return;

    // Apply the suggested parameters
    if (currentBoxParams) {
      dispatch(applyAISuggestions(analysisResults.suggestedParams));
    } else {
      dispatch(createBoxParams(analysisResults.suggestedParams));
    }

    // Show success notification
    dispatch(addNotification({
      type: 'success',
      title: 'AI Suggestions Applied',
      message: `Applied ${selectedInsights.size} design insights to your box parameters`,
      autoHide: true,
    }));

    dispatch(setShowAnalysisResults(false));
    setAnalysisResults(null);
    setSelectedInsights(new Set());
  }, [analysisResults, selectedInsights, currentBoxParams, dispatch]);

  const handleInsightToggle = useCallback((index: number) => {
    setSelectedInsights(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  }, []);

  const handleStartNewAnalysis = useCallback(() => {
    dispatch(setImageUploadOpen(true));
    setAnalysisResults(null);
    setSelectedInsights(new Set());
    dispatch(setShowAnalysisResults(false));
  }, [dispatch]);

  const getConfidenceColor = (confidence: number): string => {
    if (confidence >= 0.8) return '#10b981'; // green
    if (confidence >= 0.6) return '#f59e0b'; // amber
    return '#ef4444'; // red
  };

  const getInsightIcon = (type: AIInsight['type']): string => {
    switch (type) {
      case 'dimension': return '📏';
      case 'material': return '🪵';
      case 'joint': return '🔗';
      case 'feature': return '⭐';
      case 'warning': return '⚠️';
      default: return '💡';
    }
  };

  return (
    <div className="ai-analysis-workflow">
      <div className="workflow-header">
        <h2>AI Image Analysis</h2>
        <p>Upload an image of your box design to get AI-powered parameter suggestions</p>
      </div>

      {/* Analysis Progress */}
      {isAnalyzing && (
        <div className="analysis-progress">
          <div className="progress-header">
            <h3>Analyzing Your Design...</h3>
            <span className="progress-percentage">{analysisProgress}%</span>
          </div>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${analysisProgress}%` }}
            />
          </div>
          <p className="progress-stage">{processingStage}</p>
        </div>
      )}

      {/* Analysis Results */}
      {showAnalysisResults && analysisResults && (
        <div className="analysis-results">
          <div className="results-header">
            <h3>Analysis Results</h3>
            <div className="overall-confidence">
              <span>Overall Confidence: </span>
              <span
                className="confidence-badge"
                style={{ backgroundColor: getConfidenceColor(analysisResults.confidence) }}
              >
                {(analysisResults.confidence * 100).toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="insights-section">
            <h4>Design Insights</h4>
            <p className="insights-description">
              Select the insights you'd like to apply to your box design:
            </p>

            <div className="insights-list">
              {analysisResults.insights.map((insight, index) => (
                <div
                  key={index}
                  className={`insight-item ${selectedInsights.has(index) ? 'selected' : ''}`}
                  onClick={() => handleInsightToggle(index)}
                >
                  <div className="insight-header">
                    <div className="insight-icon">{getInsightIcon(insight.type)}</div>
                    <div className="insight-content">
                      <div className="insight-description">{insight.description}</div>
                      <div className="insight-reasoning">{insight.reasoning}</div>
                    </div>
                    <div className="insight-confidence">
                      <span
                        className="confidence-indicator"
                        style={{ backgroundColor: getConfidenceColor(insight.confidence) }}
                      >
                        {(insight.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                  <div className="insight-checkbox">
                    <input
                      type="checkbox"
                      checked={selectedInsights.has(index)}
                      onChange={() => handleInsightToggle(index)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Alternative Designs */}
          {analysisResults.alternativeDesigns && analysisResults.alternativeDesigns.length > 0 && (
            <div className="alternatives-section">
              <h4>Alternative Design Suggestions</h4>
              <p>{analysisResults.alternativeDesigns.length} alternative interpretations found</p>
              {/* TODO: Implement alternative designs display */}
            </div>
          )}

          <div className="results-actions">
            <button
              className="secondary-button"
              onClick={() => dispatch(setShowAnalysisResults(false))}
            >
              Cancel
            </button>
            <button
              className="primary-button"
              onClick={handleApplyInsights}
              disabled={selectedInsights.size === 0}
            >
              Apply {selectedInsights.size} Insight{selectedInsights.size !== 1 ? 's' : ''}
            </button>
          </div>
        </div>
      )}

      {/* Start Analysis Button */}
      {!isAnalyzing && !showAnalysisResults && (
        <div className="start-analysis-section">
          <button
            className="primary-button large"
            onClick={handleStartNewAnalysis}
          >
            📷 Upload Image for AI Analysis
          </button>

          {usageData && (
            <div className="usage-info">
              <p>
                Images analyzed today: {usageData.imagesAnalyzed} |
                Estimated cost: ${usageData.costEstimate.toFixed(3)}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Image Upload Modal */}
      <ImageUpload onImageAnalyze={handleImageAnalyze} />
    </div>
  );
};

export default AIAnalysisWorkflow;