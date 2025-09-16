'use client';

import React, { useState, useEffect } from 'react';
import { Ruler, Layers, Zap, Clock, RotateCcw, Info } from 'lucide-react';
import { LaserMaterial, LaserParameters } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

interface ParameterControlsProps {
  selectedMaterial?: LaserMaterial;
  thickness: number;
  operation: 'cut' | 'engrave';
  engraveDepth: number;
  quality: LaserParameters['quality'];
  onThicknessChange: (thickness: number) => void;
  onOperationChange: (operation: 'cut' | 'engrave') => void;
  onEngraveDepthChange: (depth: number) => void;
  onQualityChange: (quality: LaserParameters['quality']) => void;
  className?: string;
}

const OPERATION_TYPES = [
  {
    value: 'cut' as const,
    label: 'Cut Through',
    icon: Layers,
    description: 'Complete cut through material',
    color: 'bg-red-500',
  },
  {
    value: 'engrave' as const,
    label: 'Engrave',
    icon: Ruler,
    description: 'Surface engraving to specified depth',
    color: 'bg-blue-500',
  },
];

const QUALITY_LEVELS = [
  {
    value: 'draft' as const,
    label: 'Draft',
    description: 'Fast, lower quality for prototyping',
    speed: 'Very Fast',
    precision: 'Low',
  },
  {
    value: 'standard' as const,
    label: 'Standard',
    description: 'Balanced speed and quality',
    speed: 'Medium',
    precision: 'Medium',
  },
  {
    value: 'high' as const,
    label: 'High',
    description: 'Slower, better edge quality',
    speed: 'Slow',
    precision: 'High',
  },
  {
    value: 'precision' as const,
    label: 'Precision',
    description: 'Slowest, best possible quality',
    speed: 'Very Slow',
    precision: 'Very High',
  },
];

export function ParameterControls({
  selectedMaterial,
  thickness,
  operation,
  engraveDepth,
  quality,
  onThicknessChange,
  onOperationChange,
  onEngraveDepthChange,
  onQualityChange,
  className,
}: ParameterControlsProps) {
  const [customThickness, setCustomThickness] = useState(false);
  const [thicknessInput, setThicknessInput] = useState(thickness.toString());

  useEffect(() => {
    setThicknessInput(thickness.toString());
  }, [thickness]);

  const handleThicknessInputChange = (value: string) => {
    setThicknessInput(value);
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue > 0) {
      onThicknessChange(numValue);
    }
  };

  const handleThicknessSliderChange = (values: number[]) => {
    const value = values[0];
    onThicknessChange(value);
    setThicknessInput(value.toString());
  };

  const getThicknessRange = () => {
    if (!selectedMaterial) return { min: 0.1, max: 25, step: 0.1 };

    const relevantParams = operation === 'cut'
      ? selectedMaterial.cuttingParameters
      : selectedMaterial.engravingParameters;

    if (relevantParams.length === 0) {
      return { min: 0.1, max: 25, step: 0.1 };
    }

    const minThickness = Math.min(...relevantParams.map(p => p.thicknessMin));
    const maxThickness = Math.max(...relevantParams.map(p => p.thicknessMax));

    return {
      min: Math.max(0.1, minThickness),
      max: Math.min(25, maxThickness),
      step: 0.1,
    };
  };

  const thicknessRange = getThicknessRange();

  const getThicknessValidation = () => {
    if (!selectedMaterial) return { isValid: true, message: '' };

    const relevantParams = operation === 'cut'
      ? selectedMaterial.cuttingParameters
      : selectedMaterial.engravingParameters;

    if (relevantParams.length === 0) {
      return {
        isValid: false,
        message: `No ${operation} parameters available for this material`,
      };
    }

    const isInRange = relevantParams.some(
      param => thickness >= param.thicknessMin && thickness <= param.thicknessMax
    );

    if (!isInRange) {
      return {
        isValid: false,
        message: `Thickness must be between ${thicknessRange.min}mm and ${thicknessRange.max}mm for ${operation}`,
      };
    }

    return { isValid: true, message: '' };
  };

  const thicknessValidation = getThicknessValidation();

  const getEngraveDepthRange = () => {
    if (!selectedMaterial || operation !== 'engrave') return { min: 0.01, max: 1, step: 0.01 };

    // Generally, engrave depth should be much less than material thickness
    const maxDepth = Math.min(thickness * 0.8, 2); // Max 80% of thickness or 2mm
    return {
      min: 0.01,
      max: maxDepth,
      step: 0.01,
    };
  };

  const engraveDepthRange = getEngraveDepthRange();

  const resetToMaterialDefaults = () => {
    if (selectedMaterial) {
      onThicknessChange(selectedMaterial.thickness);
      setCustomThickness(false);
    }
  };

  return (
    <div className={cn('parameter-controls space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          Laser Parameters
        </h3>
        {selectedMaterial && (
          <Button
            variant="outline"
            size="sm"
            onClick={resetToMaterialDefaults}
            className="flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Reset to Defaults
          </Button>
        )}
      </div>

      {/* Operation Type */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Operation Type</Label>
        <div className="grid grid-cols-2 gap-3">
          {OPERATION_TYPES.map((opType) => {
            const Icon = opType.icon;
            return (
              <button
                key={opType.value}
                type="button"
                onClick={() => onOperationChange(opType.value)}
                className={cn(
                  'p-4 rounded-lg border-2 transition-all hover:shadow-md',
                  operation === opType.value
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={cn('p-2 rounded-lg text-white', opType.color)}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-sm">{opType.label}</div>
                    <div className="text-xs text-gray-500">{opType.description}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Material Thickness */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-medium">Material Thickness</Label>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="custom-thickness"
              checked={customThickness}
              onChange={(e) => setCustomThickness(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="custom-thickness" className="text-xs text-gray-500">
              Custom thickness
            </label>
          </div>
        </div>

        {customThickness ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min="0.1"
                max="50"
                step="0.1"
                value={thicknessInput}
                onChange={(e) => handleThicknessInputChange(e.target.value)}
                className={cn(
                  'flex-1',
                  !thicknessValidation.isValid && 'border-red-500 focus:border-red-500'
                )}
                placeholder="Enter thickness"
              />
              <span className="text-sm text-gray-500 whitespace-nowrap">mm</span>
            </div>
            {!thicknessValidation.isValid && (
              <p className="text-sm text-red-600" role="alert">
                {thicknessValidation.message}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="px-3 py-2 bg-gray-50 dark:bg-gray-800 rounded-md">
              <div className="flex items-center justify-between">
                <span className="text-sm">Current: {thickness}mm</span>
                <Badge variant={thicknessValidation.isValid ? 'default' : 'destructive'}>
                  {thicknessValidation.isValid ? 'Valid' : 'Invalid'}
                </Badge>
              </div>
            </div>
            <div className="space-y-2">
              <Slider
                value={[thickness]}
                onValueChange={handleThicknessSliderChange}
                min={thicknessRange.min}
                max={thicknessRange.max}
                step={thicknessRange.step}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>{thicknessRange.min}mm</span>
                <span>{thicknessRange.max}mm</span>
              </div>
            </div>
            {!thicknessValidation.isValid && (
              <p className="text-sm text-red-600" role="alert">
                {thicknessValidation.message}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Engrave Depth (only for engraving) */}
      {operation === 'engrave' && (
        <div className="space-y-3">
          <Label className="text-sm font-medium">Engrave Depth</Label>
          <div className="space-y-3">
            <div className="px-3 py-2 bg-gray-50 dark:bg-gray-800 rounded-md">
              <div className="flex items-center justify-between">
                <span className="text-sm">Depth: {engraveDepth.toFixed(2)}mm</span>
                <span className="text-xs text-gray-500">
                  {((engraveDepth / thickness) * 100).toFixed(1)}% of thickness
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Slider
                value={[engraveDepth]}
                onValueChange={(values) => onEngraveDepthChange(values[0])}
                min={engraveDepthRange.min}
                max={engraveDepthRange.max}
                step={engraveDepthRange.step}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>{engraveDepthRange.min}mm</span>
                <span>{engraveDepthRange.max.toFixed(2)}mm</span>
              </div>
            </div>
            <div className="flex items-start gap-2 p-2 bg-amber-50 dark:bg-amber-900/20 rounded-md border border-amber-200 dark:border-amber-800">
              <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Engrave depth affects material strength. Deeper engraving may weaken thin materials.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quality Level */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Quality Level</Label>
        <div className="grid grid-cols-2 gap-2">
          {QUALITY_LEVELS.map((level) => (
            <button
              key={level.value}
              type="button"
              onClick={() => onQualityChange(level.value)}
              className={cn(
                'p-3 rounded-lg border text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800',
                quality === level.value
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-600'
                  : 'border-gray-200 dark:border-gray-700'
              )}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm">{level.label}</span>
                  {quality === level.value && (
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                  )}
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {level.description}
                </p>
                <div className="flex gap-3 text-xs">
                  <span className="text-gray-500">
                    Speed: <span className="font-medium">{level.speed}</span>
                  </span>
                  <span className="text-gray-500">
                    Precision: <span className="font-medium">{level.precision}</span>
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Parameter Summary */}
      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg space-y-2">
        <h4 className="font-medium text-sm flex items-center gap-2">
          <Zap className="w-4 h-4" />
          Parameter Summary
        </h4>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Operation:</span>
            <span className="ml-2 font-medium capitalize">{operation}</span>
          </div>
          <div>
            <span className="text-gray-500">Quality:</span>
            <span className="ml-2 font-medium capitalize">{quality}</span>
          </div>
          <div>
            <span className="text-gray-500">Thickness:</span>
            <span className="ml-2 font-medium">{thickness}mm</span>
          </div>
          {operation === 'engrave' && (
            <div>
              <span className="text-gray-500">Depth:</span>
              <span className="ml-2 font-medium">{engraveDepth.toFixed(2)}mm</span>
            </div>
          )}
        </div>
        {selectedMaterial && (
          <div className="text-xs text-gray-500 pt-1 border-t border-gray-200 dark:border-gray-700">
            Material: {selectedMaterial.name} • Kerf: {selectedMaterial.kerfCompensation}mm
          </div>
        )}
      </div>
    </div>
  );
}