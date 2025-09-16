'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PromptAnalysis } from '@/types/ai-generation';
import {
  Clock,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle,
  Lightbulb,
  Sparkles,
  Copy,
  RotateCcw
} from 'lucide-react';

interface PromptTextareaProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  analysis?: PromptAnalysis | null;
  promptHistory?: string[];
  className?: string;
}

export const PromptTextarea: React.FC<PromptTextareaProps> = ({
  id,
  value,
  onChange,
  placeholder,
  analysis,
  promptHistory = [],
  className
}) => {
  const [showHistory, setShowHistory] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [cursorPosition, setCursorPosition] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleTextareaChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    setCursorPosition(e.target.selectionStart);
  }, [onChange]);

  const handleHistorySelect = useCallback((historicalPrompt: string) => {
    onChange(historicalPrompt);
    setShowHistory(false);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [onChange]);

  const handleSuggestionInsert = useCallback((suggestion: string) => {
    const before = value.slice(0, cursorPosition);
    const after = value.slice(cursorPosition);
    const newValue = before + suggestion + after;
    onChange(newValue);
    setShowSuggestions(false);

    // Move cursor after the inserted text
    setTimeout(() => {
      if (textareaRef.current) {
        const newPosition = cursorPosition + suggestion.length;
        textareaRef.current.setSelectionRange(newPosition, newPosition);
        textareaRef.current.focus();
      }
    }, 0);
  }, [value, cursorPosition, onChange]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [value]);

  const getAnalysisColor = () => {
    if (!analysis) return 'text-gray-500';
    if (analysis.estimatedQuality > 0.7) return 'text-green-600';
    if (analysis.estimatedQuality > 0.4) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getAnalysisIcon = () => {
    if (!analysis) return <AlertTriangle className="w-4 h-4" />;
    if (analysis.estimatedQuality > 0.7) return <CheckCircle className="w-4 h-4" />;
    if (analysis.estimatedQuality > 0.4) return <AlertTriangle className="w-4 h-4" />;
    return <AlertTriangle className="w-4 h-4" />;
  };

  const suggestions = [
    'high contrast',
    'bold lines',
    'simple design',
    'vector style',
    'line art',
    'minimalist',
    'clean edges',
    'monochrome',
    'silhouette',
    'geometric'
  ];

  return (
    <div className={cn('space-y-2', className)}>
      {/* Main Textarea */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          id={id}
          value={value}
          onChange={handleTextareaChange}
          onSelect={(e) => setCursorPosition((e.target as HTMLTextAreaElement).selectionStart)}
          placeholder={placeholder}
          className={cn(
            'w-full min-h-[120px] px-3 py-2 border rounded-md resize-none transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
            analysis?.laserSuitability.issues.length > 0 && 'border-yellow-400 bg-yellow-50',
            'placeholder:text-gray-400'
          )}
          style={{ height: 'auto' }}
        />

        {/* Character Count */}
        <div className="absolute bottom-2 right-2 text-xs text-gray-400">
          {value.length} chars
        </div>

        {/* Quick Actions */}
        <div className="absolute top-2 right-2 flex space-x-1">
          {value && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange('')}
              className="h-6 px-2 text-gray-500 hover:text-gray-700"
            >
              <RotateCcw className="w-3 h-3" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSuggestions(!showSuggestions)}
            className="h-6 px-2 text-gray-500 hover:text-blue-600"
          >
            <Sparkles className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* Analysis Display */}
      {analysis && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className={getAnalysisColor()}>
                {getAnalysisIcon()}
              </div>
              <span className="text-sm font-medium">
                Prompt Analysis
              </span>
            </div>
            <div className="text-right text-xs text-gray-600">
              <div>Quality: <span className={cn('font-medium', getAnalysisColor())}>
                {Math.round(analysis.estimatedQuality * 100)}%
              </span></div>
              <div>Laser Score: <span className={cn('font-medium',
                analysis.laserSuitability.score > 0.7 ? 'text-green-600' :
                analysis.laserSuitability.score > 0.4 ? 'text-yellow-600' : 'text-red-600'
              )}>
                {Math.round(analysis.laserSuitability.score * 100)}%
              </span></div>
            </div>
          </div>

          {/* Issues and Suggestions */}
          {(analysis.laserSuitability.issues.length > 0 || analysis.suggestedImprovements.length > 0) && (
            <div className="space-y-2 text-xs">
              {analysis.laserSuitability.issues.length > 0 && (
                <div className="flex items-start space-x-2 text-yellow-700">
                  <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                  <div>
                    <div className="font-medium">Issues:</div>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                      {analysis.laserSuitability.issues.map((issue, index) => (
                        <li key={index}>{issue}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {analysis.suggestedImprovements.length > 0 && (
                <div className="flex items-start space-x-2 text-blue-700">
                  <Lightbulb className="w-3 h-3 mt-0.5 flex-shrink-0" />
                  <div>
                    <div className="font-medium">Suggestions:</div>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                      {analysis.suggestedImprovements.map((suggestion, index) => (
                        <li key={index}>{suggestion}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Complexity Indicator */}
          <div className="flex items-center space-x-2 text-xs text-gray-600 pt-1 border-t border-gray-200">
            <span>Complexity:</span>
            <span className={cn(
              'px-2 py-0.5 rounded font-medium',
              analysis.complexity === 'simple' && 'bg-green-100 text-green-700',
              analysis.complexity === 'moderate' && 'bg-yellow-100 text-yellow-700',
              analysis.complexity === 'complex' && 'bg-red-100 text-red-700'
            )}>
              {analysis.complexity}
            </span>
            <span className="text-gray-400">•</span>
            <span>{analysis.length} characters</span>
          </div>
        </div>
      )}

      {/* Prompt Suggestions */}
      {showSuggestions && (
        <div className="bg-white border border-gray-200 rounded-lg p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-blue-500" />
              <span className="text-sm font-medium">Quick Suggestions</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSuggestions(false)}
            >
              <ChevronUp className="w-4 h-4" />
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {suggestions.map((suggestion, index) => (
              <Button
                key={index}
                variant="ghost"
                size="sm"
                onClick={() => handleSuggestionInsert(`, ${suggestion}`)}
                className="justify-start h-auto p-2 text-xs text-gray-700 hover:text-blue-600 hover:bg-blue-50"
              >
                <Copy className="w-3 h-3 mr-1" />
                {suggestion}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Prompt History */}
      {promptHistory.length > 0 && (
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowHistory(!showHistory)}
            className="w-full justify-between text-xs text-gray-600 hover:text-gray-800"
          >
            <div className="flex items-center space-x-2">
              <Clock className="w-3 h-3" />
              <span>Recent Prompts ({promptHistory.length})</span>
            </div>
            {showHistory ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </Button>

          {showHistory && (
            <div className="bg-white border border-gray-200 rounded-lg max-h-32 overflow-y-auto">
              {promptHistory.map((prompt, index) => (
                <button
                  key={index}
                  onClick={() => handleHistorySelect(prompt)}
                  className="w-full text-left p-2 text-xs text-gray-700 hover:bg-gray-50 border-b border-gray-100 last:border-b-0 truncate"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};