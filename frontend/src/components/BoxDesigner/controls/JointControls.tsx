'use client';

import React from 'react';
import { BoxJointConfig, JointType, ValidationError } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface JointControlsProps {
  joints?: BoxJointConfig;
  onChange: (joints: BoxJointConfig) => void;
  errors?: ValidationError[];
  className?: string;
}

const JOINT_TYPES = [
  {
    value: 'finger',
    label: 'Finger Joint',
    description: 'Interlocking rectangular tabs and slots',
    difficulty: 'Easy',
    strength: 'High',
  },
  {
    value: 'dado',
    label: 'Dado Joint',
    description: 'Grooves cut to fit material thickness',
    difficulty: 'Medium',
    strength: 'Very High',
  },
  {
    value: 'rabbet',
    label: 'Rabbet Joint',
    description: 'Step-cut edges for overlapping',
    difficulty: 'Easy',
    strength: 'Medium',
  },
  {
    value: 'box',
    label: 'Box Joint',
    description: 'Square-cut interlocking fingers',
    difficulty: 'Hard',
    strength: 'Very High',
  },
  {
    value: 'dovetail',
    label: 'Dovetail Joint',
    description: 'Trapezoidal interlocking pins',
    difficulty: 'Very Hard',
    strength: 'Maximum',
  },
] as const;

export function JointControls({
  joints,
  onChange,
  errors = [],
  className,
}: JointControlsProps) {
  const currentJoints = joints || {
    type: 'finger',
    margin: 5,
    kerf: 0.1,
  };

  const getFieldError = (field: string) => {
    return errors.find(error => error.field === field)?.message;
  };

  const handleTypeChange = (type: JointType) => {
    // Reset joint-specific settings when type changes
    const baseJoints = {
      type,
      margin: currentJoints.margin,
      kerf: currentJoints.kerf,
    };

    // Add default settings based on joint type
    switch (type) {
      case 'finger':
        onChange({
          ...baseJoints,
          fingerWidth: 6, // Default finger width
        });
        break;
      case 'box':
        onChange({
          ...baseJoints,
          fingerCount: 3, // Default finger count
        });
        break;
      default:
        onChange(baseJoints);
    }
  };

  const handleFieldChange = (field: keyof BoxJointConfig, value: string | number) => {
    if (typeof value === 'string') {
      const numValue = parseFloat(value);
      if (isNaN(numValue)) return;
      value = numValue;
    }

    onChange({
      ...currentJoints,
      [field]: value,
    });
  };

  const selectedJointInfo = JOINT_TYPES.find(j => j.value === currentJoints.type);

  return (
    <div className={cn('joint-controls space-y-4', className)}>
      {/* Joint Type Selection */}
      <div className="field-group">
        <Label className="text-sm font-medium">Joint Type</Label>
        <div className="mt-2 space-y-2">
          {JOINT_TYPES.map((joint) => (
            <button
              key={joint.value}
              type="button"
              onClick={() => handleTypeChange(joint.value)}
              className={cn(
                'w-full p-3 text-left rounded-md border transition-colors',
                currentJoints.type === joint.value
                  ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
              aria-pressed={currentJoints.type === joint.value}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-medium">{joint.label}</div>
                  <div className="text-sm opacity-75 mt-1">{joint.description}</div>
                </div>
                <div className="text-xs space-y-1 text-right">
                  <div className="opacity-75">Difficulty: {joint.difficulty}</div>
                  <div className="opacity-75">Strength: {joint.strength}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Joint-specific Controls */}
      {currentJoints.type === 'finger' && (
        <div className="field-group">
          <Label htmlFor="finger-width" className="text-sm font-medium">
            Finger Width (mm)
          </Label>
          <Input
            id="finger-width"
            type="number"
            min="1"
            max="50"
            step="0.1"
            value={currentJoints.fingerWidth || ''}
            onChange={(e) => handleFieldChange('fingerWidth', e.target.value)}
            placeholder="Auto calculate"
            className={cn(
              'mt-1',
              getFieldError('joints.fingerWidth') && 'border-red-500 focus:border-red-500'
            )}
            aria-describedby={
              getFieldError('joints.fingerWidth') ? 'finger-width-error' : 'finger-width-help'
            }
          />
          <p id="finger-width-help" className="mt-1 text-xs text-gray-500">
            Leave empty to auto-calculate based on dimensions
          </p>
          {getFieldError('joints.fingerWidth') && (
            <p id="finger-width-error" className="mt-1 text-sm text-red-600" role="alert">
              {getFieldError('joints.fingerWidth')}
            </p>
          )}
        </div>
      )}

      {currentJoints.type === 'box' && (
        <div className="field-group">
          <Label htmlFor="finger-count" className="text-sm font-medium">
            Finger Count
          </Label>
          <Input
            id="finger-count"
            type="number"
            min="1"
            max="20"
            step="1"
            value={currentJoints.fingerCount || ''}
            onChange={(e) => handleFieldChange('fingerCount', e.target.value)}
            className={cn(
              'mt-1',
              getFieldError('joints.fingerCount') && 'border-red-500 focus:border-red-500'
            )}
            aria-describedby={getFieldError('joints.fingerCount') ? 'finger-count-error' : undefined}
          />
          {getFieldError('joints.fingerCount') && (
            <p id="finger-count-error" className="mt-1 text-sm text-red-600" role="alert">
              {getFieldError('joints.fingerCount')}
            </p>
          )}
        </div>
      )}

      {/* Margin */}
      <div className="field-group">
        <Label htmlFor="margin" className="text-sm font-medium">
          Edge Margin (mm)
        </Label>
        <Input
          id="margin"
          type="number"
          min="0"
          max="50"
          step="0.1"
          value={currentJoints.margin}
          onChange={(e) => handleFieldChange('margin', e.target.value)}
          className={cn(
            'mt-1',
            getFieldError('joints.margin') && 'border-red-500 focus:border-red-500'
          )}
          aria-describedby={getFieldError('joints.margin') ? 'margin-error' : 'margin-help'}
        />
        <p id="margin-help" className="mt-1 text-xs text-gray-500">
          Distance from edge to first joint
        </p>
        {getFieldError('joints.margin') && (
          <p id="margin-error" className="mt-1 text-sm text-red-600" role="alert">
            {getFieldError('joints.margin')}
          </p>
        )}
      </div>

      {/* Kerf Compensation */}
      <div className="field-group">
        <Label htmlFor="joint-kerf" className="text-sm font-medium">
          Joint Kerf (mm)
        </Label>
        <Input
          id="joint-kerf"
          type="number"
          min="0"
          max="1"
          step="0.01"
          value={currentJoints.kerf}
          onChange={(e) => handleFieldChange('kerf', e.target.value)}
          className="mt-1"
          aria-describedby="joint-kerf-help"
        />
        <p id="joint-kerf-help" className="mt-1 text-xs text-gray-500">
          Additional kerf compensation for joints
        </p>
      </div>

      {/* Joint Preview Info */}
      {selectedJointInfo && (
        <div className="joint-summary p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
          <div className="flex items-center justify-between mb-2">
            <span className="font-medium text-sm">{selectedJointInfo.label}</span>
            <span className="text-xs px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded">
              {selectedJointInfo.difficulty}
            </span>
          </div>
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-2">
            {selectedJointInfo.description}
          </p>
          <div className="text-xs text-gray-600 dark:text-gray-400 space-y-1">
            <p>Strength: {selectedJointInfo.strength}</p>
            <p>Margin: {currentJoints.margin}mm</p>
            <p>Kerf: {currentJoints.kerf}mm</p>
            {currentJoints.fingerWidth && (
              <p>Finger Width: {currentJoints.fingerWidth}mm</p>
            )}
            {currentJoints.fingerCount && (
              <p>Finger Count: {currentJoints.fingerCount}</p>
            )}
          </div>
        </div>
      )}

      {/* Joint Tips */}
      <div className="joint-tips p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md">
        <h4 className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-1">
          Tip
        </h4>
        <p className="text-xs text-blue-700 dark:text-blue-300">
          {getJointTip(currentJoints.type)}
        </p>
      </div>
    </div>
  );
}

function getJointTip(jointType: JointType): string {
  const tips = {
    finger: 'Finger joints are strongest when finger width equals material thickness.',
    dado: 'Dado joints provide excellent strength but require precise cutting.',
    rabbet: 'Rabbet joints are easy to cut and perfect for beginners.',
    box: 'Box joints offer maximum strength but require precise alignment.',
    dovetail: 'Dovetail joints are mechanically locked and resist pulling forces.',
  };
  return tips[jointType];
}