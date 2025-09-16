'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GenerationParameters } from '@/types/ai-generation';
import {
  Settings,
  Shuffle,
  RotateCcw,
  Info,
  Sliders,
  Zap,
  Clock,
  Target
} from 'lucide-react';

interface ParameterControlsProps {
  parameters: GenerationParameters;
  onParametersChange: (updates: Partial<GenerationParameters>) => void;
  className?: string;
}

export const ParameterControls: React.FC<ParameterControlsProps> = ({
  parameters,
  onParametersChange,
  className
}) => {
  const handleRandomSeed = () => {
    onParametersChange({ seed: Math.floor(Math.random() * 1000000) });
  };

  const handleResetParameters = () => {
    onParametersChange({
      steps: 25,
      guidance: 7.5,
      sampler: 'euler_a',
      scheduler: 'normal'
    });
  };

  const samplers = [
    { value: 'euler', label: 'Euler', description: 'Fast and stable' },
    { value: 'euler_a', label: 'Euler A', description: 'Ancestral sampling, more creative' },
    { value: 'dpm_2', label: 'DPM 2', description: 'High quality, slower' },
    { value: 'dpm_2_a', label: 'DPM 2 A', description: 'Ancestral DPM, creative' },
    { value: 'lms', label: 'LMS', description: 'Linear multistep' },
    { value: 'plms', label: 'PLMS', description: 'Pseudo linear multistep' },
    { value: 'ddim', label: 'DDIM', description: 'Denoising diffusion implicit' }
  ] as const;

  const schedulers = [
    { value: 'normal', label: 'Normal', description: 'Standard scheduling' },
    { value: 'karras', label: 'Karras', description: 'Karras noise schedule' },
    { value: 'exponential', label: 'Exponential', description: 'Exponential decay' }
  ] as const;

  const getStepRecommendation = (steps: number) => {
    if (steps < 15) return { color: 'text-red-600', text: 'Too low - may produce poor quality' };
    if (steps < 25) return { color: 'text-yellow-600', text: 'Acceptable for quick tests' };
    if (steps <= 35) return { color: 'text-green-600', text: 'Good balance of quality and speed' };
    if (steps <= 50) return { color: 'text-blue-600', text: 'High quality, slower generation' };
    return { color: 'text-purple-600', text: 'Maximum quality, very slow' };
  };

  const getGuidanceRecommendation = (guidance: number) => {
    if (guidance < 5) return { color: 'text-yellow-600', text: 'Low adherence to prompt' };
    if (guidance <= 9) return { color: 'text-green-600', text: 'Good balance' };
    if (guidance <= 12) return { color: 'text-blue-600', text: 'High prompt adherence' };
    return { color: 'text-red-600', text: 'May cause over-saturation' };
  };

  const stepRec = getStepRecommendation(parameters.steps);
  const guidanceRec = getGuidanceRecommendation(parameters.guidance);

  const estimatedTime = Math.ceil(parameters.steps * 2 * parameters.batchSize);

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Settings className="w-4 h-4 text-gray-600" />
          <h4 className="text-sm font-medium text-gray-900">Advanced Parameters</h4>
        </div>
        <div className="flex space-x-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRandomSeed}
            className="text-xs"
          >
            <Shuffle className="w-3 h-3 mr-1" />
            Random Seed
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetParameters}
            className="text-xs"
          >
            <RotateCcw className="w-3 h-3 mr-1" />
            Reset
          </Button>
        </div>
      </div>

      {/* Quality Settings */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 text-sm font-medium text-gray-700">
          <Target className="w-4 h-4" />
          <span>Quality Settings</span>
        </div>

        {/* Steps */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="steps" className="text-sm">
              Inference Steps
            </Label>
            <div className="flex items-center space-x-2">
              <span className="text-xs text-gray-500">{parameters.steps}</span>
              <div className={cn('text-xs', stepRec.color)}>
                <Info className="w-3 h-3 inline mr-1" />
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <input
              type="range"
              id="steps"
              min="10"
              max="100"
              step="5"
              value={parameters.steps}
              onChange={(e) => onParametersChange({ steps: parseInt(e.target.value) })}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>10 (fast)</span>
              <span>50 (balanced)</span>
              <span>100 (max quality)</span>
            </div>
            <p className={cn('text-xs', stepRec.color)}>{stepRec.text}</p>
          </div>
        </div>

        {/* Guidance Scale */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="guidance" className="text-sm">
              Guidance Scale
            </Label>
            <div className="flex items-center space-x-2">
              <span className="text-xs text-gray-500">{parameters.guidance}</span>
              <div className={cn('text-xs', guidanceRec.color)}>
                <Info className="w-3 h-3 inline mr-1" />
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <input
              type="range"
              id="guidance"
              min="1"
              max="20"
              step="0.5"
              value={parameters.guidance}
              onChange={(e) => onParametersChange({ guidance: parseFloat(e.target.value) })}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>1 (creative)</span>
              <span>7.5 (balanced)</span>
              <span>20 (strict)</span>
            </div>
            <p className={cn('text-xs', guidanceRec.color)}>{guidanceRec.text}</p>
          </div>
        </div>

        {/* Seed */}
        <div className="space-y-2">
          <Label htmlFor="seed" className="text-sm">
            Seed (Optional)
          </Label>
          <div className="flex space-x-2">
            <Input
              id="seed"
              type="number"
              placeholder="Random"
              value={parameters.seed || ''}
              onChange={(e) => {
                const seedValue = e.target.value ? parseInt(e.target.value) : undefined;
                if (seedValue !== undefined) {
                  onParametersChange({ seed: seedValue });
                } else {
                  onParametersChange({ seed: undefined } as Partial<GenerationParameters>);
                }
              }}
              className="flex-1"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRandomSeed}
            >
              <Shuffle className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-gray-500">
            Leave empty for random seed. Use same seed to reproduce results.
          </p>
        </div>
      </div>

      {/* Algorithm Settings */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 text-sm font-medium text-gray-700">
          <Sliders className="w-4 h-4" />
          <span>Algorithm Settings</span>
        </div>

        {/* Sampler */}
        <div className="space-y-2">
          <Label htmlFor="sampler" className="text-sm">
            Sampler
          </Label>
          <select
            id="sampler"
            value={parameters.sampler}
            onChange={(e) => onParametersChange({ sampler: e.target.value as any })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          >
            {samplers.map((sampler) => (
              <option key={sampler.value} value={sampler.value}>
                {sampler.label} - {sampler.description}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500">
            Different samplers produce different results. Euler A is recommended for most cases.
          </p>
        </div>

        {/* Scheduler */}
        <div className="space-y-2">
          <Label htmlFor="scheduler" className="text-sm">
            Noise Schedule
          </Label>
          <select
            id="scheduler"
            value={parameters.scheduler}
            onChange={(e) => onParametersChange({ scheduler: e.target.value as any })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          >
            {schedulers.map((scheduler) => (
              <option key={scheduler.value} value={scheduler.value}>
                {scheduler.label} - {scheduler.description}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500">
            Controls how noise is reduced during generation. Normal works well for most cases.
          </p>
        </div>
      </div>

      {/* Batch Settings */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 text-sm font-medium text-gray-700">
          <Zap className="w-4 h-4" />
          <span>Batch Generation</span>
        </div>

        {/* Batch Size */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="batch-size" className="text-sm">
              Batch Size
            </Label>
            <span className="text-xs text-gray-500">{parameters.batchSize} image{parameters.batchSize > 1 ? 's' : ''}</span>
          </div>
          <div className="space-y-1">
            <input
              type="range"
              id="batch-size"
              min="1"
              max="8"
              step="1"
              value={parameters.batchSize}
              onChange={(e) => onParametersChange({ batchSize: parseInt(e.target.value) })}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>1</span>
              <span>4</span>
              <span>8</span>
            </div>
            <p className="text-xs text-gray-500">
              Generate multiple variations at once. Higher batch sizes use more memory.
            </p>
          </div>
        </div>

        {/* Variation Strength */}
        {parameters.batchSize > 1 && (
          <div className="space-y-2">
            <Label htmlFor="variation-strength" className="text-sm">
              Variation Strength
            </Label>
            <div className="space-y-1">
              <input
                type="range"
                id="variation-strength"
                min="0"
                max="1"
                step="0.1"
                value={parameters.variationStrength || 0.3}
                onChange={(e) => onParametersChange({ variationStrength: parseFloat(e.target.value) })}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>0 (identical)</span>
                <span>0.5 (balanced)</span>
                <span>1.0 (very different)</span>
              </div>
              <p className="text-xs text-gray-500">
                Controls how different batch variations will be from each other.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Estimation Summary */}
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
        <div className="flex items-center space-x-2 mb-3">
          <Clock className="w-4 h-4 text-gray-600" />
          <span className="text-sm font-medium text-gray-700">Generation Estimate</span>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-600">Time:</span>
            <span className="ml-2 font-medium">~{Math.floor(estimatedTime / 60)}m {estimatedTime % 60}s</span>
          </div>
          <div>
            <span className="text-gray-600">Images:</span>
            <span className="ml-2 font-medium">{parameters.batchSize}</span>
          </div>
          <div>
            <span className="text-gray-600">Quality:</span>
            <span className="ml-2 font-medium">
              {parameters.steps >= 30 ? 'High' : parameters.steps >= 20 ? 'Good' : 'Fast'}
            </span>
          </div>
          <div>
            <span className="text-gray-600">Memory:</span>
            <span className="ml-2 font-medium">
              {parameters.batchSize > 4 ? 'High' : parameters.batchSize > 2 ? 'Medium' : 'Low'}
            </span>
          </div>
        </div>

        {/* Warnings */}
        {(parameters.steps > 50 || parameters.batchSize > 6) && (
          <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs text-yellow-800">
            <div className="flex items-start space-x-1">
              <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
              <div>
                {parameters.steps > 50 && <p>High step count will increase generation time significantly.</p>}
                {parameters.batchSize > 6 && <p>Large batch sizes may cause memory issues on some systems.</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};