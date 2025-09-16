'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PromptSuggestion } from '@/types/ai-generation';
import {
  Sparkles,
  Plus,
  Lightbulb,
  Target,
  Zap,
  RefreshCw,
  Search,
  TrendingUp,
  Brain,
  Wand2
} from 'lucide-react';

interface PromptSuggestionsProps {
  currentPrompt: string;
  onSuggestionApply: (suggestion: string) => void;
  laserOptimized?: boolean;
  className?: string;
}

export const PromptSuggestions: React.FC<PromptSuggestionsProps> = ({
  currentPrompt,
  onSuggestionApply,
  laserOptimized = false,
  className
}) => {
  const [suggestions, setSuggestions] = useState<PromptSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'enhance' | 'style' | 'laser' | 'complete'>('enhance');

  // Mock AI suggestion generation
  const generateSuggestions = async (prompt: string, category: string) => {
    setIsLoading(true);

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 1000));

    const baseSuggestions: Record<string, PromptSuggestion[]> = {
      enhance: [
        {
          text: `${prompt}, highly detailed, professional quality`,
          category: 'Quality Enhancement',
          confidence: 0.9,
          reasoning: 'Adds quality modifiers to improve overall output'
        },
        {
          text: `${prompt}, sharp focus, crisp lines`,
          category: 'Quality Enhancement',
          confidence: 0.85,
          reasoning: 'Emphasizes clarity which is important for laser cutting'
        },
        {
          text: `${prompt}, masterpiece, best quality, ultra-detailed`,
          category: 'Quality Enhancement',
          confidence: 0.8,
          reasoning: 'Boosts generation quality with standard enhancement terms'
        }
      ],
      style: [
        {
          text: `${prompt}, minimalist design, clean aesthetic`,
          category: 'Style Modification',
          confidence: 0.88,
          reasoning: 'Minimalist styles work excellently with laser cutting'
        },
        {
          text: `${prompt}, geometric patterns, symmetrical design`,
          category: 'Style Modification',
          confidence: 0.82,
          reasoning: 'Geometric elements are ideal for precision laser work'
        },
        {
          text: `${prompt}, art nouveau style, decorative elements`,
          category: 'Style Modification',
          confidence: 0.75,
          reasoning: 'Art nouveau provides elegant curves suitable for engraving'
        }
      ],
      laser: [
        {
          text: `${prompt}, high contrast, black and white, bold lines`,
          category: 'Laser Optimization',
          confidence: 0.95,
          reasoning: 'High contrast is essential for clear laser cutting paths'
        },
        {
          text: `${prompt}, vector art style, clean edges, no gradients`,
          category: 'Laser Optimization',
          confidence: 0.92,
          reasoning: 'Vector style eliminates problematic gradients and soft edges'
        },
        {
          text: `${prompt}, engraving style, etching technique, line art`,
          category: 'Laser Optimization',
          confidence: 0.9,
          reasoning: 'Engraving terminology guides AI toward laser-compatible outputs'
        },
        {
          text: `${prompt}, silhouette style, solid shapes, defined boundaries`,
          category: 'Laser Optimization',
          confidence: 0.87,
          reasoning: 'Silhouettes provide clear cutting paths with minimal complexity'
        }
      ],
      complete: [
        {
          text: 'elegant mandala design, intricate geometric patterns, symmetrical, high contrast, vector art style, engraving quality',
          category: 'Complete Prompt',
          confidence: 0.9,
          reasoning: 'Ready-to-use prompt for decorative laser engraving'
        },
        {
          text: 'minimalist logo design, clean lines, simple shapes, corporate style, monochrome, professional quality',
          category: 'Complete Prompt',
          confidence: 0.88,
          reasoning: 'Perfect for business logo laser engraving applications'
        },
        {
          text: 'nature silhouette, mountain landscape, trees, birds, high contrast, black and white, detailed outlines',
          category: 'Complete Prompt',
          confidence: 0.85,
          reasoning: 'Nature themes are popular for decorative laser cutting'
        }
      ]
    };

    // If current prompt is empty, provide complete prompts
    if (!prompt.trim() && category !== 'complete') {
      setSuggestions(baseSuggestions.complete);
      setIsLoading(false);
      return;
    }

    setSuggestions(baseSuggestions[category] || []);
    setIsLoading(false);
  };

  // Generate suggestions when prompt or category changes
  useEffect(() => {
    generateSuggestions(currentPrompt, selectedCategory);
  }, [currentPrompt, selectedCategory]);

  const handleRefreshSuggestions = () => {
    generateSuggestions(currentPrompt, selectedCategory);
  };

  const handleApplySuggestion = (suggestion: PromptSuggestion) => {
    onSuggestionApply(suggestion.text);
  };

  const categories = [
    {
      id: 'enhance',
      label: 'Enhance',
      icon: TrendingUp,
      description: 'Improve existing prompt'
    },
    {
      id: 'style',
      label: 'Style',
      icon: Wand2,
      description: 'Add style modifiers'
    },
    {
      id: 'laser',
      label: 'Laser Ready',
      icon: Zap,
      description: 'Optimize for laser cutting'
    },
    {
      id: 'complete',
      label: 'Complete',
      icon: Brain,
      description: 'Ready-made prompts'
    }
  ];

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.9) return 'text-green-600';
    if (confidence >= 0.8) return 'text-blue-600';
    if (confidence >= 0.7) return 'text-yellow-600';
    return 'text-gray-600';
  };

  const getConfidenceLabel = (confidence: number) => {
    if (confidence >= 0.9) return 'Excellent';
    if (confidence >= 0.8) return 'Good';
    if (confidence >= 0.7) return 'Fair';
    return 'Low';
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Sparkles className="w-4 h-4 text-purple-500" />
          <h4 className="text-sm font-medium text-gray-900">AI Suggestions</h4>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleRefreshSuggestions}
          disabled={isLoading}
        >
          <RefreshCw className={cn('w-4 h-4', isLoading && 'animate-spin')} />
        </Button>
      </div>

      {/* Category Tabs */}
      <div className="flex space-x-1 bg-gray-100 rounded-lg p-1">
        {categories.map((category) => {
          const Icon = category.icon;
          return (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id as any)}
              className={cn(
                'flex items-center space-x-2 px-3 py-2 rounded-md text-sm font-medium transition-colors flex-1',
                selectedCategory === category.id
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-800'
              )}
            >
              <Icon className="w-3 h-3" />
              <span className="hidden sm:inline">{category.label}</span>
            </button>
          );
        })}
      </div>

      {/* Category Description */}
      <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded border">
        {categories.find(c => c.id === selectedCategory)?.description}
      </div>

      {/* Suggestions List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="bg-gray-200 h-4 rounded mb-2"></div>
                <div className="bg-gray-100 h-3 rounded w-3/4"></div>
              </div>
            ))}
          </div>
        ) : suggestions.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Search className="w-8 h-8 mx-auto mb-2" />
            <p className="text-sm">No suggestions available</p>
            <p className="text-xs mt-1">
              {currentPrompt.trim()
                ? 'Try a different category or refresh suggestions'
                : 'Enter a prompt to get personalized suggestions'
              }
            </p>
          </div>
        ) : (
          suggestions.map((suggestion, index) => (
            <div
              key={index}
              className="border border-gray-200 rounded-lg p-4 hover:border-gray-300 transition-colors"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center space-x-2">
                  <div className="flex items-center space-x-1">
                    <Lightbulb className="w-3 h-3 text-yellow-500" />
                    <span className="text-xs font-medium text-gray-600">
                      {suggestion.category}
                    </span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <Target className="w-3 h-3 text-gray-400" />
                    <span className={cn(
                      'text-xs font-medium',
                      getConfidenceColor(suggestion.confidence)
                    )}>
                      {getConfidenceLabel(suggestion.confidence)}
                    </span>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleApplySuggestion(suggestion)}
                  className="text-xs"
                >
                  <Plus className="w-3 h-3 mr-1" />
                  Use This
                </Button>
              </div>

              <div className="space-y-2">
                <div className="text-sm text-gray-900 bg-gray-50 p-2 rounded border line-clamp-3">
                  {suggestion.text}
                </div>

                <div className="text-xs text-gray-600">
                  <span className="font-medium">Why this helps:</span> {suggestion.reasoning}
                </div>
              </div>

              {/* Quality Indicators */}
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-100">
                <div className="flex items-center space-x-3 text-xs text-gray-500">
                  <div className="flex items-center space-x-1">
                    <div className={cn(
                      'w-2 h-2 rounded-full',
                      suggestion.confidence >= 0.9 ? 'bg-green-400' :
                      suggestion.confidence >= 0.8 ? 'bg-blue-400' :
                      suggestion.confidence >= 0.7 ? 'bg-yellow-400' : 'bg-gray-400'
                    )} />
                    <span>Confidence: {Math.round(suggestion.confidence * 100)}%</span>
                  </div>
                  {selectedCategory === 'laser' && (
                    <div className="flex items-center space-x-1">
                      <Zap className="w-3 h-3 text-green-500" />
                      <span>Laser Optimized</span>
                    </div>
                  )}
                </div>

                <div className="text-xs text-gray-400">
                  Suggestion #{index + 1}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Help Text */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <div className="flex items-start space-x-2">
          <Lightbulb className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-xs text-blue-800">
            <p className="font-medium mb-1">💡 How AI Suggestions Work</p>
            <ul className="space-y-1">
              <li>• <strong>Enhance:</strong> Adds quality and detail modifiers to your existing prompt</li>
              <li>• <strong>Style:</strong> Suggests artistic styles that work well with laser cutting</li>
              <li>• <strong>Laser Ready:</strong> Optimizes prompts specifically for laser engraving compatibility</li>
              <li>• <strong>Complete:</strong> Provides ready-to-use prompts for common laser engraving projects</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};