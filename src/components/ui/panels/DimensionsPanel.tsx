import React, { useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateDimensions } from '@/store/slices/boxParamsSlice';
import { validateBoxParameters } from '@/store/slices/geometrySlice';
import NumberInput from '../controls/NumberInput';
import Select from '../controls/Select';
import type { Dimensions } from '@/types/boxParams';

interface DimensionsPanelProps {
  className?: string;
}

export const DimensionsPanel: React.FC<DimensionsPanelProps> = ({
  className = '',
}) => {
  const dispatch = useAppDispatch();
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const { validation } = useAppSelector(state => state.geometry);

  const dimensions = boxParams?.dimensions || {
    width: 100,
    height: 100,
    depth: 100,
    unit: 'mm' as const,
  };

  const handleDimensionChange = useCallback((field: keyof Dimensions) => (value: number | string) => {
    const updates = { [field]: value };
    dispatch(updateDimensions(updates));

    // Trigger validation after a brief delay
    if (boxParams) {
      setTimeout(() => {
        dispatch(validateBoxParameters({ boxParams: { ...boxParams, dimensions: { ...dimensions, ...updates } } }));
      }, 300);
    }
  }, [dispatch, boxParams, dimensions]);

  const unitOptions = [
    { value: 'mm', label: 'Millimeters (mm)', description: 'Metric system - recommended for precision' },
    { value: 'cm', label: 'Centimeters (cm)', description: 'Metric system - larger measurements' },
    { value: 'in', label: 'Inches (in)', description: 'Imperial system' },
  ];

  // Validation errors for specific fields
  const getFieldError = (field: string): string | undefined => {
    return validation.errors.find(error => error.toLowerCase().includes(field))
  };

  const hasValidationWarnings = validation.warnings.length > 0;
  const hasValidationErrors = validation.errors.length > 0;

  // Calculate volume and surface area
  const volume = dimensions.width * dimensions.height * dimensions.depth;
  const surfaceArea = 2 * (
    dimensions.width * dimensions.height +
    dimensions.width * dimensions.depth +
    dimensions.height * dimensions.depth
  );

  // Unit conversion factors to mm
  const unitFactors = { mm: 1, cm: 10, in: 25.4 };
  const factor = unitFactors[dimensions.unit];
  const volumeInMm3 = volume * Math.pow(factor, 3);
  const surfaceAreaInMm2 = surfaceArea * Math.pow(factor, 2);

  return (
    <div className={`dimensions-panel ${className}`}>
      <div className="panel-header">
        <h3>Box Dimensions</h3>
        <div className="panel-status">
          {hasValidationErrors && (
            <span className="status-indicator status-indicator--error" aria-label="Validation errors">
              ⚠️
            </span>
          )}
          {!hasValidationErrors && hasValidationWarnings && (
            <span className="status-indicator status-indicator--warning" aria-label="Validation warnings">
              ⚠️
            </span>
          )}
          {!hasValidationErrors && !hasValidationWarnings && boxParams && (
            <span className="status-indicator status-indicator--success" aria-label="Valid dimensions">
              ✓
            </span>
          )}
        </div>
      </div>

      <div className="panel-content">
        <div className="form-row">
          <Select
            id="dimensions-unit"
            label="Measurement Unit"
            value={dimensions.unit}
            options={unitOptions}
            onChange={handleDimensionChange('unit')}
            helpText="Choose your preferred measurement system"
          />
        </div>

        <div className="form-grid form-grid--3-col">
          <NumberInput
            id="dimensions-width"
            label="Width"
            value={dimensions.width}
            onChange={handleDimensionChange('width')}
            min={1}
            max={1000}
            step={dimensions.unit === 'in' ? 0.125 : 1}
            unit={dimensions.unit}
            precision={dimensions.unit === 'in' ? 3 : 1}
            error={getFieldError('width')}
            helpText="Internal width of the box"
            aria-describedby="dimensions-help"
          />

          <NumberInput
            id="dimensions-height"
            label="Height"
            value={dimensions.height}
            onChange={handleDimensionChange('height')}
            min={1}
            max={1000}
            step={dimensions.unit === 'in' ? 0.125 : 1}
            unit={dimensions.unit}
            precision={dimensions.unit === 'in' ? 3 : 1}
            error={getFieldError('height')}
            helpText="Internal height of the box"
            aria-describedby="dimensions-help"
          />

          <NumberInput
            id="dimensions-depth"
            label="Depth"
            value={dimensions.depth}
            onChange={handleDimensionChange('depth')}
            min={1}
            max={1000}
            step={dimensions.unit === 'in' ? 0.125 : 1}
            unit={dimensions.unit}
            precision={dimensions.unit === 'in' ? 3 : 1}
            error={getFieldError('depth')}
            helpText="Internal depth of the box"
            aria-describedby="dimensions-help"
          />
        </div>

        {/* Calculated Properties */}
        <div className="calculated-properties">
          <h4>Calculated Properties</h4>
          <div className="properties-grid">
            <div className="property">
              <span className="property-label">Volume:</span>
              <span className="property-value">
                {volume.toFixed(1)} {dimensions.unit}³
                {dimensions.unit !== 'mm' && (
                  <span className="property-conversion">
                    ({(volumeInMm3 / 1000).toFixed(1)} cm³)
                  </span>
                )}
              </span>
            </div>

            <div className="property">
              <span className="property-label">Surface Area:</span>
              <span className="property-value">
                {surfaceArea.toFixed(1)} {dimensions.unit}²
                {dimensions.unit !== 'mm' && (
                  <span className="property-conversion">
                    ({(surfaceAreaInMm2 / 100).toFixed(1)} cm²)
                  </span>
                )}
              </span>
            </div>

            <div className="property">
              <span className="property-label">Aspect Ratio:</span>
              <span className="property-value">
                {(dimensions.width / dimensions.height).toFixed(2)} : 1
              </span>
            </div>
          </div>
        </div>

        {/* Validation Messages */}
        {hasValidationErrors && (
          <div className="validation-errors" role="alert">
            <h4>Validation Errors</h4>
            <ul>
              {validation.errors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {hasValidationWarnings && (
          <div className="validation-warnings">
            <h4>Recommendations</h4>
            <ul>
              {validation.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <div id="dimensions-help" className="help-text">
          Enter the internal dimensions of your box. All measurements will be adjusted for material thickness and joint tolerances during generation.
        </div>
      </div>
    </div>
  );
};

export default DimensionsPanel;