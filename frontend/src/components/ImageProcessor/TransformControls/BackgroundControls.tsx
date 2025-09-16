'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import { Slider } from './Slider';

interface BackgroundControlsProps {
  parameters: ProcessingParameters['backgroundRemoval'];
  onParametersChange: (updates: Partial<ProcessingParameters['backgroundRemoval']>) => void;
  disabled?: boolean;
}

export const BackgroundControls: React.FC<BackgroundControlsProps> = ({
  parameters,
  onParametersChange,
  disabled = false
}) => {
  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-3">
        <input
          type="checkbox"
          id="background-removal-enabled"
          checked={parameters.enabled}
          onChange={(e) => onParametersChange({ enabled: e.target.checked })}
          disabled={disabled}
          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
        />
        <Label htmlFor="background-removal-enabled" className="text-sm font-medium text-gray-700">
          Enable Background Removal
        </Label>
      </div>

      {parameters.enabled && (
        <>
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Tolerance: {(parameters.tolerance * 100).toFixed(0)}%
            </Label>
            <Slider
              value={[parameters.tolerance]}
              onValueChange={([value]) => onParametersChange({ tolerance: value })}
              min={0.01}
              max={0.5}
              step={0.01}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              How similar colors must be to the background to be removed. Lower values are more selective.
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Edge Feathering: {parameters.feathering}px
            </Label>
            <Slider
              value={[parameters.feathering]}
              onValueChange={([value]) => onParametersChange({ feathering: value })}
              min={0}
              max={20}
              step={1}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Softens the edges of the removed background for smoother transitions.
            </p>
          </div>

          <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-orange-800 mb-1">
              Background Removal Tips
            </h4>
            <ul className="text-xs text-orange-700 space-y-1">
              <li>• Works best with solid or simple backgrounds</li>
              <li>• Start with low tolerance and increase gradually</li>
              <li>• Use feathering to avoid harsh edges</li>
              <li>• Preview changes before final processing</li>
            </ul>
          </div>
        </>
      )}

      {!parameters.enabled && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-center">
          <p className="text-sm text-gray-600">
            Enable background removal to automatically detect and remove backgrounds from your images.
          </p>
        </div>
      )}
    </div>
  );
};