'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import { Slider } from './Slider';

interface ContrastControlsProps {
  parameters: ProcessingParameters['contrast'];
  onParametersChange: (updates: Partial<ProcessingParameters['contrast']>) => void;
  disabled?: boolean;
}

export const ContrastControls: React.FC<ContrastControlsProps> = ({
  parameters,
  onParametersChange,
  disabled = false
}) => {
  return (
    <div className="space-y-6">
      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Contrast: {(parameters.value * 100).toFixed(0)}%
        </Label>
        <Slider
          value={[parameters.value]}
          onValueChange={([value]) => onParametersChange({ value })}
          min={0.1}
          max={3.0}
          step={0.1}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Adjust image contrast. Values above 1.0 increase contrast, below 1.0 decrease it.
        </p>
      </div>

      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Brightness: {parameters.brightness > 0 ? '+' : ''}{parameters.brightness}
        </Label>
        <Slider
          value={[parameters.brightness]}
          onValueChange={([value]) => onParametersChange({ brightness: value })}
          min={-100}
          max={100}
          step={1}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Adjust image brightness. Positive values brighten, negative values darken.
        </p>
      </div>

      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Gamma: {parameters.gamma.toFixed(2)}
        </Label>
        <Slider
          value={[parameters.gamma]}
          onValueChange={([value]) => onParametersChange({ gamma: value })}
          min={0.1}
          max={3.0}
          step={0.1}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Gamma correction. Values below 1.0 brighten midtones, above 1.0 darken them.
        </p>
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
        <h4 className="text-sm font-medium text-yellow-800 mb-1">
          Contrast & Brightness Tips
        </h4>
        <ul className="text-xs text-yellow-700 space-y-1">
          <li>• Increase contrast for better edge detection</li>
          <li>• Adjust brightness before other transformations</li>
          <li>• Use gamma to fine-tune midtone details</li>
        </ul>
      </div>
    </div>
  );
};