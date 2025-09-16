'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs } from '@/components/ui/tabs';
import {
  GenerationParameters,
  PromptTemplate,
  PromptAnalysis,
  ASPECT_RATIOS,
  MATERIAL_TYPES,
  LASER_OPTIMIZED_NEGATIVE_PROMPTS
} from '@/types/ai-generation';
import { PromptTextarea } from './PromptTextarea';
import { TemplateSelector } from './TemplateSelector';
import { ParameterControls } from './ParameterControls';
import { PromptSuggestions } from './PromptSuggestions';
import { LaserOptimizationPanel } from './LaserOptimizationPanel';
import {
  Wand2,
  Settings,
  Lightbulb,
  ChevronDown,
  ChevronUp,
  Sparkles
} from 'lucide-react';

interface PromptBuilderProps {
  parameters: GenerationParameters;
  onParametersChange: (parameters: GenerationParameters) => void;
  promptHistory: string[];
  isGenerating: boolean;
  showAdvanced: boolean;
  onAdvancedToggle: () => void;
  onGenerate: () => void;
  className?: string;
}

export const PromptBuilder: React.FC<PromptBuilderProps> = ({
  parameters,
  onParametersChange,
  promptHistory,
  isGenerating,
  showAdvanced,
  onAdvancedToggle,
  onGenerate,
  className
}) => {
  const [activeTab, setActiveTab] = useState<'basic' | 'templates' | 'suggestions'>('basic');
  const [promptAnalysis, setPromptAnalysis] = useState<PromptAnalysis | null>(null);

  const handlePromptChange = useCallback((prompt: string) => {
    onParametersChange({ ...parameters, prompt });

    // Analyze prompt
    const analysis = analyzePrompt(prompt);
    setPromptAnalysis(analysis);
  }, [parameters, onParametersChange]);

  const handleNegativePromptChange = useCallback((negativePrompt: string) => {
    onParametersChange({ ...parameters, negativePrompt });
  }, [parameters, onParametersChange]);

  const handleTemplateSelect = useCallback((template: PromptTemplate) => {
    onParametersChange({
      ...parameters,
      prompt: template.prompt,
      negativePrompt: template.negativePrompt,
      ...template.recommendedParameters
    });
  }, [parameters, onParametersChange]);

  const handleParameterUpdate = useCallback((updates: Partial<GenerationParameters>) => {
    onParametersChange({ ...parameters, ...updates });
  }, [parameters, onParametersChange]);

  const handleOptimizeForLaser = useCallback(() => {
    const laserOptimizedPrompt = optimizePromptForLaser(parameters.prompt);
    const laserOptimizedNegative = `${parameters.negativePrompt}, ${LASER_OPTIMIZED_NEGATIVE_PROMPTS}`;

    onParametersChange({
      ...parameters,
      prompt: laserOptimizedPrompt,
      negativePrompt: laserOptimizedNegative,
      laserOptimization: {
        ...parameters.laserOptimization,
        enabled: true,
        contrastBoost: 0.8,
        edgeEnhancement: 0.7
      }
    });
  }, [parameters, onParametersChange]);

  const isValid = useMemo(() => {
    return parameters.prompt.trim().length > 0;
  }, [parameters.prompt]);

  const estimatedTime = useMemo(() => {
    const baseTime = parameters.steps * 2; // 2 seconds per step
    const batchMultiplier = parameters.batchSize;
    return Math.ceil(baseTime * batchMultiplier);
  }, [parameters.steps, parameters.batchSize]);

  return (
    <div className={cn('bg-white border-r border-gray-200 flex flex-col h-full', className)}>
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium text-gray-900">Prompt Builder</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleOptimizeForLaser}
            className="text-blue-600"
          >
            <Sparkles className="w-4 h-4 mr-2" />
            Optimize for Laser
          </Button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <div className="flex">
          {[
            { id: 'basic', label: 'Basic', icon: Wand2 },
            { id: 'templates', label: 'Templates', icon: Lightbulb },
            { id: 'suggestions', label: 'AI Suggestions', icon: Sparkles }
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id as any)}
              className={cn(
                'flex items-center px-4 py-3 text-sm font-medium border-b-2 transition-colors',
                activeTab === id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              )}
            >
              <Icon className="w-4 h-4 mr-2" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-4 space-y-4">
          {activeTab === 'basic' && (
            <>
              {/* Main Prompt */}
              <div className="space-y-2">
                <Label htmlFor="prompt">Prompt</Label>
                <PromptTextarea
                  id="prompt"
                  value={parameters.prompt}
                  onChange={handlePromptChange}
                  placeholder="Describe the image you want to generate for laser engraving..."
                  analysis={promptAnalysis}
                  promptHistory={promptHistory}
                />
              </div>

              {/* Negative Prompt */}
              <div className="space-y-2">
                <Label htmlFor="negative-prompt">Negative Prompt</Label>
                <textarea
                  id="negative-prompt"
                  value={parameters.negativePrompt}
                  onChange={(e) => handleNegativePromptChange(e.target.value)}
                  placeholder="What to avoid in the generated image..."
                  className="w-full h-20 px-3 py-2 border border-gray-300 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Quick Settings */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="aspect-ratio">Aspect Ratio</Label>
                  <select
                    id="aspect-ratio"
                    value={parameters.aspectRatio}
                    onChange={(e) => {
                      const ratio = ASPECT_RATIOS.find(r => r.value === e.target.value);
                      if (ratio) {
                        handleParameterUpdate({
                          aspectRatio: ratio.value,
                          width: ratio.width,
                          height: ratio.height
                        });
                      }
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {ASPECT_RATIOS.map((ratio) => (
                      <option key={ratio.value} value={ratio.value}>
                        {ratio.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="batch-size">Batch Size</Label>
                  <Input
                    id="batch-size"
                    type="number"
                    min="1"
                    max="8"
                    value={parameters.batchSize}
                    onChange={(e) => handleParameterUpdate({ batchSize: parseInt(e.target.value) || 1 })}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'templates' && (
            <TemplateSelector
              onTemplateSelect={handleTemplateSelect}
              currentPrompt={parameters.prompt}
            />
          )}

          {activeTab === 'suggestions' && (
            <PromptSuggestions
              currentPrompt={parameters.prompt}
              onSuggestionApply={handlePromptChange}
              laserOptimized={parameters.laserOptimization.enabled}
            />
          )}

          {/* Laser Optimization Panel */}
          <LaserOptimizationPanel
            optimization={parameters.laserOptimization}
            onOptimizationChange={(laserOptimization) =>
              handleParameterUpdate({ laserOptimization })
            }
          />

          {/* Advanced Settings */}
          <div className="space-y-4">
            <button
              onClick={onAdvancedToggle}
              className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <div className="flex items-center">
                <Settings className="w-4 h-4 mr-2 text-gray-600" />
                <span className="text-sm font-medium text-gray-700">Advanced Settings</span>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-gray-600" />
              ) : (
                <ChevronDown className="w-4 h-4 text-gray-600" />
              )}
            </button>

            {showAdvanced && (
              <ParameterControls
                parameters={parameters}
                onParametersChange={handleParameterUpdate}
              />
            )}
          </div>
        </div>
      </div>

      {/* Generation Controls */}
      <div className="p-4 border-t border-gray-200 bg-gray-50">
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm text-gray-600">
            Est. {estimatedTime}s • {parameters.batchSize} image{parameters.batchSize > 1 ? 's' : ''}
          </div>
          {promptAnalysis && (
            <div className="text-sm text-gray-600">
              Quality: <span className={cn(
                'font-medium',
                promptAnalysis.estimatedQuality > 0.7 ? 'text-green-600' :
                promptAnalysis.estimatedQuality > 0.4 ? 'text-yellow-600' : 'text-red-600'
              )}>
                {Math.round(promptAnalysis.estimatedQuality * 100)}%
              </span>
            </div>
          )}
        </div>

        <Button
          onClick={onGenerate}
          disabled={!isValid || isGenerating}
          className="w-full"
          size="lg"
        >
          <Wand2 className="w-4 h-4 mr-2" />
          {isGenerating ? 'Generating...' : 'Generate Image'}
        </Button>

        {promptAnalysis?.laserSuitability.issues.length > 0 && (
          <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded-md">
            <p className="text-xs text-yellow-800">
              <strong>Laser Tip:</strong> {promptAnalysis.laserSuitability.suggestions[0]}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

// Helper functions
function analyzePrompt(prompt: string): PromptAnalysis {
  const length = prompt.length;
  const wordCount = prompt.split(/\s+/).length;

  // Complexity based on word count and structure
  let complexity: 'simple' | 'moderate' | 'complex' = 'simple';
  if (wordCount > 20) complexity = 'complex';
  else if (wordCount > 10) complexity = 'moderate';

  // Laser suitability analysis
  const laserUnfriendlyTerms = ['gradient', 'soft', 'blur', 'transparent', 'realistic', 'photograph'];
  const laserFriendlyTerms = ['line art', 'vector', 'simple', 'bold', 'high contrast', 'silhouette'];

  const unfriendlyCount = laserUnfriendlyTerms.reduce((count, term) =>
    count + (prompt.toLowerCase().includes(term) ? 1 : 0), 0
  );
  const friendlyCount = laserFriendlyTerms.reduce((count, term) =>
    count + (prompt.toLowerCase().includes(term) ? 1 : 0), 0
  );

  const laserScore = Math.max(0, Math.min(1, (friendlyCount - unfriendlyCount * 0.5 + 0.5)));

  const issues: string[] = [];
  const suggestions: string[] = [];

  if (unfriendlyCount > 0) {
    issues.push('Contains terms that may not work well with laser cutting');
    suggestions.push('Consider adding "high contrast, simple lines" to improve laser compatibility');
  }

  if (wordCount < 5) {
    suggestions.push('Add more descriptive terms for better results');
  }

  return {
    length,
    complexity,
    laserSuitability: {
      score: laserScore,
      issues,
      suggestions
    },
    estimatedQuality: Math.min(1, (wordCount / 15) * 0.7 + laserScore * 0.3),
    suggestedImprovements: suggestions
  };
}

function optimizePromptForLaser(prompt: string): string {
  if (!prompt.includes('high contrast') && !prompt.includes('bold')) {
    prompt = `high contrast, bold, ${prompt}`;
  }

  if (!prompt.includes('line art') && !prompt.includes('vector') && !prompt.includes('simple')) {
    prompt = `${prompt}, simple line art style`;
  }

  return prompt;
}