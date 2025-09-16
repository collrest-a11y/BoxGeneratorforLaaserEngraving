'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import { Slider } from './Slider';

interface LineArtControlsProps {
  parameters: ProcessingParameters['lineArt'];
  onParametersChange: (updates: Partial<ProcessingParameters['lineArt']>) => void;
  disabled?: boolean;
}

export const LineArtControls: React.FC<LineArtControlsProps> = ({
  parameters,
  onParametersChange,
  disabled = false
}) => {
  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-3">
        <input
          type="checkbox"
          id="line-art-enabled"
          checked={parameters.enabled}
          onChange={(e) => onParametersChange({ enabled: e.target.checked })}
          disabled={disabled}
          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
        />
        <Label htmlFor="line-art-enabled" className="text-sm font-medium text-gray-700">
          Enable Line Art Conversion
        </Label>
      </div>

      {parameters.enabled && (
        <>
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Line Thickness: {parameters.thickness}px
            </Label>
            <Slider
              value={[parameters.thickness]}
              onValueChange={([value]) => onParametersChange({ thickness: value })}
              min={1}
              max={5}
              step={1}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Thickness of the generated line art strokes.
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Detail Level: {(parameters.detailLevel * 100).toFixed(0)}%
            </Label>
            <Slider
              value={[parameters.detailLevel]}
              onValueChange={([value]) => onParametersChange({ detailLevel: value })}
              min={0.1}
              max={1.0}
              step={0.05}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Amount of detail to preserve. Higher values keep more fine details.
            </p>
          </div>

          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">
              Smoothing: {(parameters.smoothing * 100).toFixed(0)}%
            </Label>
            <Slider
              value={[parameters.smoothing]}
              onValueChange={([value]) => onParametersChange({ smoothing: value })}
              min={0.0}
              max={1.0}
              step={0.05}
              disabled={disabled}
            />
            <p className="text-xs text-gray-500 mt-1">
              Apply smoothing to reduce noise and create cleaner lines.
            </p>
          </div>

          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-green-800 mb-1">
              Line Art Tips
            </h4>
            <ul className="text-xs text-green-700 space-y-1">
              <li>• Works best with high-contrast photos</li>
              <li>• Adjust detail level based on image complexity</li>
              <li>• Use moderate smoothing for cleaner results</li>
              <li>• Thicker lines work better for laser engraving</li>
            </ul>
          </div>
        </>
      )}

      {!parameters.enabled && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-center">
          <p className="text-sm text-gray-600">
            Enable line art conversion to transform photos into sketch-like drawings perfect for laser engraving.
          </p>
        </div>
      )}
    </div>
  );
};