'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import { Slider } from './Slider';
import { Select } from './Select';

interface EdgeDetectionControlsProps {
  parameters: ProcessingParameters['edgeDetection'];
  onParametersChange: (updates: Partial<ProcessingParameters['edgeDetection']>) => void;
  disabled?: boolean;
}

export const EdgeDetectionControls: React.FC<EdgeDetectionControlsProps> = ({
  parameters,
  onParametersChange,
  disabled = false
}) => {
  const algorithmOptions = [
    { value: 'canny', label: 'Canny Edge Detection' },
    { value: 'sobel', label: 'Sobel Operator' },
    { value: 'roberts', label: 'Roberts Cross-Gradient' }
  ];

  return (
    <div className="space-y-6">
      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Edge Detection Algorithm
        </Label>
        <Select
          value={parameters.algorithm}
          onValueChange={(value) => onParametersChange({ algorithm: value as typeof parameters.algorithm })}
          options={algorithmOptions}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Choose the edge detection method that works best for your image
        </p>
      </div>

      {parameters.algorithm === 'canny' && (
        <>
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Lower Threshold: {parameters.threshold1}
            </Label>
            <Slider
              value={[parameters.threshold1]}
              onValueChange={([value]) => onParametersChange({ threshold1: value })}
              min={1}
              max={200}
              step={1}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Lower threshold for edge detection. Lower values detect more edges.
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Upper Threshold: {parameters.threshold2}
            </Label>
            <Slider
              value={[parameters.threshold2]}
              onValueChange={([value]) => onParametersChange({ threshold2: value })}
              min={1}
              max={300}
              step={1}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Upper threshold for edge detection. Should be 2-3x lower threshold.
            </p>
          </div>
        </>
      )}

      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Sensitivity: {(parameters.sensitivity * 100).toFixed(0)}%
        </Label>
        <Slider
          value={[parameters.sensitivity]}
          onValueChange={([value]) => onParametersChange({ sensitivity: value })}
          min={0.1}
          max={2.0}
          step={0.1}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Overall sensitivity for edge detection. Higher values detect more subtle edges.
        </p>
      </div>

      {/* Algorithm-specific help text */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h4 className="text-sm font-medium text-blue-800 mb-1">
          {algorithmOptions.find(opt => opt.value === parameters.algorithm)?.label}
        </h4>
        <p className="text-xs text-blue-700">
          {parameters.algorithm === 'canny' &&
            'Best for most images. Provides clean, thin edges with noise reduction.'}
          {parameters.algorithm === 'sobel' &&
            'Good for detecting horizontal and vertical edges. Works well with high-contrast images.'}
          {parameters.algorithm === 'roberts' &&
            'Fast edge detection with diagonal emphasis. Good for simple shapes.'}
        </p>
      </div>
    </div>
  );
};