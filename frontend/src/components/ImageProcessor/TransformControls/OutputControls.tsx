'use client';

import React from 'react';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import { Slider } from './Slider';
import { Select } from './Select';

interface OutputControlsProps {
  parameters: ProcessingParameters['output'];
  onParametersChange: (updates: Partial<ProcessingParameters['output']>) => void;
  disabled?: boolean;
}

export const OutputControls: React.FC<OutputControlsProps> = ({
  parameters,
  onParametersChange,
  disabled = false
}) => {
  const formatOptions = [
    { value: 'png', label: 'PNG (Raster)' },
    { value: 'svg', label: 'SVG (Vector)' },
    { value: 'pdf', label: 'PDF (Print Ready)' }
  ];

  const dpiOptions = [
    { value: 150, label: '150 DPI (Draft)' },
    { value: 300, label: '300 DPI (Standard)' },
    { value: 600, label: '600 DPI (High Quality)' },
    { value: 1200, label: '1200 DPI (Ultra High)' }
  ];

  return (
    <div className="space-y-6">
      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Output Format
        </Label>
        <Select
          value={parameters.format}
          onValueChange={(value) => onParametersChange({ format: value as typeof parameters.format })}
          options={formatOptions}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Choose the output format based on your laser engraver requirements
        </p>
      </div>

      <div>
        <Label className="text-sm font-medium text-gray-700 mb-2 block">
          Resolution (DPI)
        </Label>
        <Select
          value={parameters.dpi.toString()}
          onValueChange={(value) => onParametersChange({ dpi: parseInt(value) })}
          options={dpiOptions.map(opt => ({ value: opt.value.toString(), label: opt.label }))}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 mt-1">
          Higher DPI provides better quality but larger file sizes
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="text-sm font-medium text-gray-700 mb-2 block">
            Width: {parameters.width}px
          </Label>
          <Slider
            value={[parameters.width]}
            onValueChange={([value]) => onParametersChange({ width: value })}
            min={100}
            max={5000}
            step={10}
            disabled={disabled}
          />
        </div>

        <div>
          <Label className="text-sm font-medium text-gray-700 mb-2 block">
            Height: {parameters.height}px
          </Label>
          <Slider
            value={[parameters.height]}
            onValueChange={([value]) => onParametersChange({ height: value })}
            min={100}
            max={5000}
            step={10}
            disabled={disabled}
          />
        </div>
      </div>

      {parameters.format !== 'svg' && (
        <div>
          <Label className="text-sm font-medium text-gray-700 mb-2 block">
            Quality: {parameters.quality}%
          </Label>
          <Slider
            value={[parameters.quality]}
            onValueChange={([value]) => onParametersChange({ quality: value })}
            min={50}
            max={100}
            step={5}
            disabled={disabled}
          />
          <p className="text-xs text-gray-500 mt-1">
            Compression quality. Higher values mean better quality but larger files.
          </p>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h4 className="text-sm font-medium text-blue-800 mb-1">
          Format Guidelines
        </h4>
        <div className="text-xs text-blue-700 space-y-1">
          {parameters.format === 'png' && (
            <p>PNG format preserves all image details and supports transparency. Best for raster laser engraving.</p>
          )}
          {parameters.format === 'svg' && (
            <p>SVG format creates scalable vector graphics. Ideal for line art and shapes that need to be resized.</p>
          )}
          {parameters.format === 'pdf' && (
            <p>PDF format is print-ready and maintains high quality. Good for professional laser cutting services.</p>
          )}
        </div>
      </div>
    </div>
  );
};