'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import { Slider } from './Slider';
import { Select } from './Select';

interface HalftoneControlsProps {
  parameters: ProcessingParameters['halftone'];
  onParametersChange: (updates: Partial<ProcessingParameters['halftone']>) => void;
  disabled?: boolean;
}

export const HalftoneControls: React.FC<HalftoneControlsProps> = ({
  parameters,
  onParametersChange,
  disabled = false
}) => {
  const patternOptions = [
    { value: 'floyd-steinberg', label: 'Floyd-Steinberg Dithering' },
    { value: 'atkinson', label: 'Atkinson Dithering' },
    { value: 'ordered', label: 'Ordered Dithering' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-3">
        <input
          type="checkbox"
          id="halftone-enabled"
          checked={parameters.enabled}
          onChange={(e) => onParametersChange({ enabled: e.target.checked })}
          disabled={disabled}
          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
        />
        <Label htmlFor="halftone-enabled" className="text-sm font-medium text-gray-700">
          Enable Halftone Processing
        </Label>
      </div>

      {parameters.enabled && (
        <>
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Dithering Pattern
            </Label>
            <Select
              value={parameters.pattern}
              onValueChange={(value) => onParametersChange({ pattern: value as typeof parameters.pattern })}
              options={patternOptions}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Choose the dithering algorithm for halftone conversion
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Density: {(parameters.density * 100).toFixed(0)}%
            </Label>
            <Slider
              value={[parameters.density]}
              onValueChange={([value]) => onParametersChange({ density: value })}
              min={0.1}
              max={1.0}
              step={0.05}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Control the density of halftone dots. Higher values create more dots.
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Dot Size: {parameters.dotSize}px
            </Label>
            <Slider
              value={[parameters.dotSize]}
              onValueChange={([value]) => onParametersChange({ dotSize: value })}
              min={1}
              max={10}
              step={1}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Size of individual halftone dots in pixels.
            </p>
          </div>

          <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-purple-800 mb-1">
              {patternOptions.find(opt => opt.value === parameters.pattern)?.label}
            </h4>
            <p className="text-xs text-purple-700">
              {parameters.pattern === 'floyd-steinberg' &&
                'Excellent for photographs. Distributes quantization error to neighboring pixels for smooth gradients.'}
              {parameters.pattern === 'atkinson' &&
                'Good balance between quality and speed. Creates distinctive artistic patterns.'}
              {parameters.pattern === 'ordered' &&
                'Fast and predictable. Creates regular dot patterns ideal for laser engraving.'}
            </p>
          </div>
        </>
      )}

      {!parameters.enabled && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-center">
          <p className="text-sm text-gray-600">
            Enable halftone processing to convert grayscale images to patterns suitable for laser engraving.
          </p>
        </div>
      )}
    </div>
  );
};