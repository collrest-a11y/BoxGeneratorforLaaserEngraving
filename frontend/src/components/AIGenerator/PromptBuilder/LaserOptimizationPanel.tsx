'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { GenerationParameters, MATERIAL_TYPES } from '@/types/ai-generation';
import {
  Zap,
  Settings,
  Info,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Target,
  Layers,
  Scissors,
  Gauge
} from 'lucide-react';

interface LaserOptimizationPanelProps {
  optimization: GenerationParameters['laserOptimization'];
  onOptimizationChange: (optimization: GenerationParameters['laserOptimization']) => void;
  className?: string;
}

export const LaserOptimizationPanel: React.FC<LaserOptimizationPanelProps> = ({
  optimization,
  onOptimizationChange,
  className
}) => {
  const [isExpanded, setIsExpanded] = useState(optimization.enabled);

  const handleToggleEnabled = () => {
    const newEnabled = !optimization.enabled;
    onOptimizationChange({
      ...optimization,
      enabled: newEnabled
    });
    setIsExpanded(newEnabled);
  };

  const handleParameterChange = (key: keyof typeof optimization, value: any) => {
    onOptimizationChange({
      ...optimization,
      [key]: value
    });
  };

  const materialInfo = {
    wood: {
      name: 'Wood',
      description: 'Natural wood materials',
      contrast: 0.8,
      edge: 0.7,
      simplification: 0.4,
      color: 'text-amber-600'
    },
    acrylic: {
      name: 'Acrylic',
      description: 'Clear and colored acrylic sheets',
      contrast: 0.9,
      edge: 0.8,
      simplification: 0.3,
      color: 'text-blue-600'
    },
    metal: {
      name: 'Metal',
      description: 'Steel, aluminum, and other metals',
      contrast: 1.0,
      edge: 0.9,
      simplification: 0.6,
      color: 'text-gray-600'
    },
    leather: {
      name: 'Leather',
      description: 'Natural and synthetic leather',
      contrast: 0.7,
      edge: 0.6,
      simplification: 0.5,
      color: 'text-amber-700'
    },
    paper: {
      name: 'Paper',
      description: 'Paper and cardboard materials',
      contrast: 0.6,
      edge: 0.5,
      simplification: 0.3,
      color: 'text-gray-500'
    }
  };

  const currentMaterial = materialInfo[optimization.materialType];

  const handleMaterialOptimize = (material: keyof typeof materialInfo) => {
    const info = materialInfo[material];
    onOptimizationChange({
      ...optimization,
      materialType: material,
      contrastBoost: info.contrast,
      edgeEnhancement: info.edge,
      simplification: info.simplification
    });
  };

  const getParameterDescription = (param: string, value: number) => {
    const percentage = Math.round(value * 100);
    switch (param) {
      case 'contrastBoost':
        return percentage > 80 ? 'Very high contrast - excellent cutting definition' :
               percentage > 60 ? 'High contrast - good for most materials' :
               percentage > 40 ? 'Moderate contrast - subtle definition' :
               'Low contrast - may be difficult to cut clearly';
      case 'edgeEnhancement':
        return percentage > 80 ? 'Maximum edge sharpness - very precise cuts' :
               percentage > 60 ? 'Enhanced edges - clean cutting lines' :
               percentage > 40 ? 'Moderate enhancement - balanced approach' :
               'Minimal enhancement - softer edges';
      case 'simplification':
        return percentage > 60 ? 'High simplification - removes fine details' :
               percentage > 40 ? 'Moderate simplification - keeps main features' :
               percentage > 20 ? 'Light simplification - preserves most detail' :
               'Minimal simplification - keeps original complexity';
      default:
        return '';
    }
  };

  return (
    <div className={cn('border border-gray-200 rounded-lg overflow-hidden', className)}>
      {/* Header */}
      <div
        className={cn(
          'p-3 cursor-pointer transition-colors',
          optimization.enabled ? 'bg-green-50 border-b border-green-200' : 'bg-gray-50 hover:bg-gray-100'
        )}
        onClick={handleToggleEnabled}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className={cn(
              'p-2 rounded-full',
              optimization.enabled ? 'bg-green-100' : 'bg-gray-100'
            )}>
              <Zap className={cn(
                'w-4 h-4',
                optimization.enabled ? 'text-green-600' : 'text-gray-400'
              )} />
            </div>
            <div>
              <h4 className={cn(
                'text-sm font-medium',
                optimization.enabled ? 'text-green-900' : 'text-gray-700'
              )}>
                Laser Optimization
              </h4>
              <p className="text-xs text-gray-600">
                {optimization.enabled
                  ? `Optimized for ${currentMaterial.name.toLowerCase()} cutting`
                  : 'Click to enable laser-specific optimizations'
                }
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {optimization.enabled && (
              <div className="text-xs text-green-600 font-medium">
                Enabled
              </div>
            )}
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-gray-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-400" />
            )}
          </div>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && optimization.enabled && (
        <div className="p-4 space-y-4">
          {/* Material Selection */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <Layers className="w-4 h-4 text-gray-600" />
              <Label className="text-sm font-medium">Target Material</Label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {MATERIAL_TYPES.map((material) => {
                const info = materialInfo[material];
                const isSelected = optimization.materialType === material;
                return (
                  <button
                    key={material}
                    onClick={() => handleParameterChange('materialType', material)}
                    className={cn(
                      'p-3 rounded-lg border-2 text-left transition-all',
                      isSelected
                        ? 'border-blue-300 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    )}
                  >
                    <div className="flex items-center space-x-2 mb-1">
                      <div className={cn('w-3 h-3 rounded-full', isSelected ? 'bg-blue-500' : 'bg-gray-300')} />
                      <span className={cn('text-sm font-medium', info.color)}>
                        {info.name}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600">{info.description}</p>
                  </button>
                );
              })}
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleMaterialOptimize(optimization.materialType)}
              className="w-full text-xs"
            >
              <Sparkles className="w-3 h-3 mr-1" />
              Auto-optimize for {currentMaterial.name}
            </Button>
          </div>

          {/* Optimization Parameters */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Settings className="w-4 h-4 text-gray-600" />
              <Label className="text-sm font-medium">Fine-tune Parameters</Label>
            </div>

            {/* Contrast Boost */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="contrast-boost" className="text-sm">
                  Contrast Enhancement
                </Label>
                <span className="text-xs text-gray-500 font-medium">
                  {Math.round(optimization.contrastBoost * 100)}%
                </span>
              </div>
              <input
                type="range"
                id="contrast-boost"
                min="0"
                max="1"
                step="0.1"
                value={optimization.contrastBoost}
                onChange={(e) => handleParameterChange('contrastBoost', parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>Subtle</span>
                <span>Balanced</span>
                <span>Maximum</span>
              </div>
              <p className="text-xs text-gray-600">
                {getParameterDescription('contrastBoost', optimization.contrastBoost)}
              </p>
            </div>

            {/* Edge Enhancement */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="edge-enhancement" className="text-sm">
                  Edge Sharpness
                </Label>
                <span className="text-xs text-gray-500 font-medium">
                  {Math.round(optimization.edgeEnhancement * 100)}%
                </span>
              </div>
              <input
                type="range"
                id="edge-enhancement"
                min="0"
                max="1"
                step="0.1"
                value={optimization.edgeEnhancement}
                onChange={(e) => handleParameterChange('edgeEnhancement', parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>Soft</span>
                <span>Sharp</span>
                <span>Precise</span>
              </div>
              <p className="text-xs text-gray-600">
                {getParameterDescription('edgeEnhancement', optimization.edgeEnhancement)}
              </p>
            </div>

            {/* Detail Simplification */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="simplification" className="text-sm">
                  Detail Simplification
                </Label>
                <span className="text-xs text-gray-500 font-medium">
                  {Math.round(optimization.simplification * 100)}%
                </span>
              </div>
              <input
                type="range"
                id="simplification"
                min="0"
                max="1"
                step="0.1"
                value={optimization.simplification}
                onChange={(e) => handleParameterChange('simplification', parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>Detailed</span>
                <span>Balanced</span>
                <span>Simple</span>
              </div>
              <p className="text-xs text-gray-600">
                {getParameterDescription('simplification', optimization.simplification)}
              </p>
            </div>
          </div>

          {/* Optimization Summary */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <div className="flex items-center space-x-2 mb-2">
              <Target className="w-4 h-4 text-gray-600" />
              <span className="text-sm font-medium text-gray-700">Optimization Summary</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-600">Material:</span>
                  <span className={cn('font-medium', currentMaterial.color)}>
                    {currentMaterial.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Contrast:</span>
                  <span className="font-medium">
                    {optimization.contrastBoost > 0.8 ? 'High' :
                     optimization.contrastBoost > 0.5 ? 'Medium' : 'Low'}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-600">Edge Quality:</span>
                  <span className="font-medium">
                    {optimization.edgeEnhancement > 0.8 ? 'Precise' :
                     optimization.edgeEnhancement > 0.5 ? 'Sharp' : 'Soft'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Complexity:</span>
                  <span className="font-medium">
                    {optimization.simplification > 0.5 ? 'Simple' :
                     optimization.simplification > 0.3 ? 'Moderate' : 'Detailed'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Help Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start space-x-2">
              <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs text-blue-800">
                <p className="font-medium mb-1">🔥 Laser Optimization Tips</p>
                <ul className="space-y-1">
                  <li>• <strong>High contrast</strong> creates clear cutting paths for the laser</li>
                  <li>• <strong>Sharp edges</strong> result in cleaner, more precise cuts</li>
                  <li>• <strong>Simplified details</strong> prevent laser from getting stuck on complex features</li>
                  <li>• Different materials require different optimization settings</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};