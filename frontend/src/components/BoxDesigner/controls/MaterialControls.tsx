'use client';

import React from 'react';
import { BoxMaterial, ValidationError } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface MaterialControlsProps {
  material?: BoxMaterial;
  onChange: (material: BoxMaterial) => void;
  errors?: ValidationError[];
  className?: string;
}

const MATERIAL_TYPES = [
  { value: 'wood', label: 'Wood', color: '#D2B48C' },
  { value: 'acrylic', label: 'Acrylic', color: '#E6E6FA' },
  { value: 'leather', label: 'Leather', color: '#8B4513' },
  { value: 'metal', label: 'Metal', color: '#C0C0C0' },
  { value: 'other', label: 'Other', color: '#F5F5F5' },
] as const;

const COMMON_MATERIALS = {
  wood: [
    { name: 'Plywood 3mm', thickness: 3, kerfCompensation: 0.1 },
    { name: 'Plywood 6mm', thickness: 6, kerfCompensation: 0.15 },
    { name: 'MDF 3mm', thickness: 3, kerfCompensation: 0.12 },
    { name: 'MDF 6mm', thickness: 6, kerfCompensation: 0.18 },
    { name: 'Birch Plywood 3mm', thickness: 3, kerfCompensation: 0.08 },
  ],
  acrylic: [
    { name: 'Acrylic 3mm', thickness: 3, kerfCompensation: 0.05 },
    { name: 'Acrylic 6mm', thickness: 6, kerfCompensation: 0.08 },
    { name: 'Clear Acrylic 3mm', thickness: 3, kerfCompensation: 0.05 },
  ],
  leather: [
    { name: 'Leather 2mm', thickness: 2, kerfCompensation: 0.02 },
    { name: 'Leather 3mm', thickness: 3, kerfCompensation: 0.03 },
  ],
  metal: [
    { name: 'Aluminum 1mm', thickness: 1, kerfCompensation: 0.05 },
    { name: 'Steel 1mm', thickness: 1, kerfCompensation: 0.08 },
  ],
  other: [],
};

export function MaterialControls({
  material,
  onChange,
  errors = [],
  className,
}: MaterialControlsProps) {
  const currentMaterial = material || {
    type: 'wood',
    thickness: 3,
    name: 'Plywood',
    kerfCompensation: 0.1,
    color: '#D2B48C',
  };

  const getFieldError = (field: string) => {
    return errors.find(error => error.field === field)?.message;
  };

  const handleTypeChange = (type: BoxMaterial['type']) => {
    const typeInfo = MATERIAL_TYPES.find(t => t.value === type);
    const commonMaterials = COMMON_MATERIALS[type];
    const defaultMaterial = commonMaterials[0];

    onChange({
      ...currentMaterial,
      type,
      color: typeInfo?.color || currentMaterial.color,
      ...(defaultMaterial && {
        name: defaultMaterial.name,
        thickness: defaultMaterial.thickness,
        kerfCompensation: defaultMaterial.kerfCompensation,
      }),
    });
  };

  const handlePresetSelect = (preset: typeof COMMON_MATERIALS.wood[0]) => {
    onChange({
      ...currentMaterial,
      name: preset.name,
      thickness: preset.thickness,
      kerfCompensation: preset.kerfCompensation,
    });
  };

  const handleFieldChange = (field: keyof BoxMaterial, value: string | number) => {
    onChange({
      ...currentMaterial,
      [field]: value,
    });
  };

  const currentPresets = COMMON_MATERIALS[currentMaterial.type];

  return (
    <div className={cn('material-controls space-y-4', className)}>
      {/* Material Type */}
      <div className="field-group">
        <Label className="text-sm font-medium">Material Type</Label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {MATERIAL_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              onClick={() => handleTypeChange(type.value)}
              className={cn(
                'p-3 text-sm font-medium rounded-md border transition-colors flex items-center gap-2',
                currentMaterial.type === type.value
                  ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
              aria-pressed={currentMaterial.type === type.value}
            >
              <div
                className="w-4 h-4 rounded border border-gray-300"
                style={{ backgroundColor: type.color }}
              />
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Material Presets */}
      {currentPresets.length > 0 && (
        <div className="field-group">
          <Label className="text-sm font-medium">Common Materials</Label>
          <div className="mt-2 space-y-1">
            {currentPresets.map((preset, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handlePresetSelect(preset)}
                className="w-full p-2 text-left text-sm rounded-md border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <div className="flex justify-between items-center">
                  <span className="font-medium">{preset.name}</span>
                  <span className="text-gray-500">{preset.thickness}mm</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Custom Material Name */}
      <div className="field-group">
        <Label htmlFor="material-name" className="text-sm font-medium">
          Material Name
        </Label>
        <Input
          id="material-name"
          type="text"
          value={currentMaterial.name}
          onChange={(e) => handleFieldChange('name', e.target.value)}
          placeholder="e.g., Birch Plywood"
          className="mt-1"
        />
      </div>

      {/* Thickness */}
      <div className="field-group">
        <Label htmlFor="thickness" className="text-sm font-medium">
          Thickness (mm)
        </Label>
        <Input
          id="thickness"
          type="number"
          min="0.1"
          max="50"
          step="0.1"
          value={currentMaterial.thickness}
          onChange={(e) => handleFieldChange('thickness', parseFloat(e.target.value) || 0)}
          className={cn(
            'mt-1',
            getFieldError('material.thickness') && 'border-red-500 focus:border-red-500'
          )}
          aria-describedby={getFieldError('material.thickness') ? 'thickness-error' : undefined}
        />
        {getFieldError('material.thickness') && (
          <p id="thickness-error" className="mt-1 text-sm text-red-600" role="alert">
            {getFieldError('material.thickness')}
          </p>
        )}
      </div>

      {/* Kerf Compensation */}
      <div className="field-group">
        <Label htmlFor="kerf-compensation" className="text-sm font-medium">
          Kerf Compensation (mm)
        </Label>
        <Input
          id="kerf-compensation"
          type="number"
          min="0"
          max="1"
          step="0.01"
          value={currentMaterial.kerfCompensation}
          onChange={(e) => handleFieldChange('kerfCompensation', parseFloat(e.target.value) || 0)}
          className={cn(
            'mt-1',
            getFieldError('material.kerfCompensation') && 'border-red-500 focus:border-red-500'
          )}
          aria-describedby={
            getFieldError('material.kerfCompensation') ? 'kerf-error' : 'kerf-help'
          }
        />
        <p id="kerf-help" className="mt-1 text-xs text-gray-500">
          Laser beam width compensation for precise fitting
        </p>
        {getFieldError('material.kerfCompensation') && (
          <p id="kerf-error" className="mt-1 text-sm text-red-600" role="alert">
            {getFieldError('material.kerfCompensation')}
          </p>
        )}
      </div>

      {/* Color Picker */}
      <div className="field-group">
        <Label htmlFor="material-color" className="text-sm font-medium">
          Preview Color
        </Label>
        <div className="mt-1 flex items-center gap-2">
          <input
            id="material-color"
            type="color"
            value={currentMaterial.color || '#D2B48C'}
            onChange={(e) => handleFieldChange('color', e.target.value)}
            className="w-8 h-8 rounded border border-gray-300 cursor-pointer"
          />
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {currentMaterial.color || '#D2B48C'}
          </span>
        </div>
      </div>

      {/* Material Summary */}
      <div className="material-summary p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
        <div className="flex items-center gap-2 mb-2">
          <div
            className="w-4 h-4 rounded border border-gray-300"
            style={{ backgroundColor: currentMaterial.color }}
          />
          <span className="font-medium text-sm">{currentMaterial.name}</span>
        </div>
        <div className="text-xs text-gray-600 dark:text-gray-400 space-y-1">
          <p>Thickness: {currentMaterial.thickness}mm</p>
          <p>Kerf: {currentMaterial.kerfCompensation}mm</p>
          <p>Type: {MATERIAL_TYPES.find(t => t.value === currentMaterial.type)?.label}</p>
        </div>
      </div>
    </div>
  );
}