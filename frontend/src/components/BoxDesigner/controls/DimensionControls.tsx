'use client';

import React from 'react';
import { BoxDimensions, UnitType, ValidationError } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface DimensionControlsProps {
  dimensions?: BoxDimensions;
  onChange: (dimensions: BoxDimensions) => void;
  errors?: ValidationError[];
  className?: string;
}

const UNITS: { value: UnitType; label: string }[] = [
  { value: 'mm', label: 'mm' },
  { value: 'cm', label: 'cm' },
  { value: 'in', label: 'in' },
  { value: 'ft', label: 'ft' },
];

export function DimensionControls({
  dimensions,
  onChange,
  errors = [],
  className,
}: DimensionControlsProps) {
  const currentDimensions = dimensions || {
    length: 100,
    width: 80,
    height: 60,
    unit: 'mm' as UnitType,
  };

  const getFieldError = (field: string) => {
    return errors.find(error => error.field === field)?.message;
  };

  const handleValueChange = (field: keyof Omit<BoxDimensions, 'unit'>, value: string) => {
    const numValue = parseFloat(value);
    if (isNaN(numValue)) return;

    onChange({
      ...currentDimensions,
      [field]: numValue,
    });
  };

  const handleUnitChange = (unit: UnitType) => {
    onChange({
      ...currentDimensions,
      unit,
    });
  };

  return (
    <div className={cn('dimension-controls space-y-4', className)}>
      {/* Length */}
      <div className="field-group">
        <Label htmlFor="length" className="text-sm font-medium">
          Length
        </Label>
        <div className="mt-1 relative">
          <Input
            id="length"
            type="number"
            min="0.1"
            step="0.1"
            value={currentDimensions.length}
            onChange={(e) => handleValueChange('length', e.target.value)}
            className={cn(
              getFieldError('dimensions.length') && 'border-red-500 focus:border-red-500'
            )}
            aria-describedby={getFieldError('dimensions.length') ? 'length-error' : undefined}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
            {currentDimensions.unit}
          </span>
        </div>
        {getFieldError('dimensions.length') && (
          <p id="length-error" className="mt-1 text-sm text-red-600" role="alert">
            {getFieldError('dimensions.length')}
          </p>
        )}
      </div>

      {/* Width */}
      <div className="field-group">
        <Label htmlFor="width" className="text-sm font-medium">
          Width
        </Label>
        <div className="mt-1 relative">
          <Input
            id="width"
            type="number"
            min="0.1"
            step="0.1"
            value={currentDimensions.width}
            onChange={(e) => handleValueChange('width', e.target.value)}
            className={cn(
              getFieldError('dimensions.width') && 'border-red-500 focus:border-red-500'
            )}
            aria-describedby={getFieldError('dimensions.width') ? 'width-error' : undefined}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
            {currentDimensions.unit}
          </span>
        </div>
        {getFieldError('dimensions.width') && (
          <p id="width-error" className="mt-1 text-sm text-red-600" role="alert">
            {getFieldError('dimensions.width')}
          </p>
        )}
      </div>

      {/* Height */}
      <div className="field-group">
        <Label htmlFor="height" className="text-sm font-medium">
          Height
        </Label>
        <div className="mt-1 relative">
          <Input
            id="height"
            type="number"
            min="0.1"
            step="0.1"
            value={currentDimensions.height}
            onChange={(e) => handleValueChange('height', e.target.value)}
            className={cn(
              getFieldError('dimensions.height') && 'border-red-500 focus:border-red-500'
            )}
            aria-describedby={getFieldError('dimensions.height') ? 'height-error' : undefined}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
            {currentDimensions.unit}
          </span>
        </div>
        {getFieldError('dimensions.height') && (
          <p id="height-error" className="mt-1 text-sm text-red-600" role="alert">
            {getFieldError('dimensions.height')}
          </p>
        )}
      </div>

      {/* Unit Selection */}
      <div className="field-group">
        <Label className="text-sm font-medium">Unit</Label>
        <div className="mt-2 flex gap-2">
          {UNITS.map((unit) => (
            <button
              key={unit.value}
              type="button"
              onClick={() => handleUnitChange(unit.value)}
              className={cn(
                'px-3 py-1 text-sm font-medium rounded-md border transition-colors',
                currentDimensions.unit === unit.value
                  ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
              aria-pressed={currentDimensions.unit === unit.value}
            >
              {unit.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dimension Summary */}
      <div className="dimension-summary p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <span className="font-medium">Box Size:</span>{' '}
          {currentDimensions.length} × {currentDimensions.width} × {currentDimensions.height}{' '}
          {currentDimensions.unit}
        </p>
        {currentDimensions.unit !== 'mm' && (
          <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
            ≈ {(currentDimensions.length * getUnitToMm(currentDimensions.unit)).toFixed(1)} ×{' '}
            {(currentDimensions.width * getUnitToMm(currentDimensions.unit)).toFixed(1)} ×{' '}
            {(currentDimensions.height * getUnitToMm(currentDimensions.unit)).toFixed(1)} mm
          </p>
        )}
      </div>
    </div>
  );
}

// Helper function for unit conversion display
function getUnitToMm(unit: UnitType): number {
  const conversions = {
    mm: 1,
    cm: 10,
    in: 25.4,
    ft: 304.8,
  };
  return conversions[unit];
}