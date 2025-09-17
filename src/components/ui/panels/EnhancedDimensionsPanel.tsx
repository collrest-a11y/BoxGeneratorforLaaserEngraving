import React, { useCallback, useEffect } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateDimensions } from '@/store/slices/boxParamsSlice';
import { addHistoryEntry } from '@/store/slices/historySlice';
import { useGeometryIntegration, useParameterValidation } from '@/hooks/useGeometryIntegration';
import { screenReader } from '@/utils/accessibility';
import NumberInput from '../controls/NumberInput';
import Select from '../controls/Select';
import Button from '../controls/Button';
import type { Dimensions } from '@/types/boxParams';

interface EnhancedDimensionsPanelProps {
  className?: string;
}

export const EnhancedDimensionsPanel: React.FC<EnhancedDimensionsPanelProps> = ({
  className = '',
}) => {
  const dispatch = useAppDispatch();
  const { current: boxParams } = useAppSelector(state => state.boxParams);

  // Integration hooks
  const {
    geometryStats,
    isGenerating,
    generateGeometry,
    isValidForGeneration,
    needsRegeneration,
  } = useGeometryIntegration();

  const {
    getFieldErrors,
    getFieldWarnings,
    validateField,
    isValid,
  } = useParameterValidation();

  const dimensions = boxParams?.dimensions || {
    width: 100,
    height: 100,
    depth: 100,
    unit: 'mm' as const,
  };

  // Handle dimension changes with validation
  const handleDimensionChange = useCallback(async (field: keyof Dimensions) => (value: number | string) => {
    if (!boxParams) return;

    const updates = { ...dimensions, [field]: value };

    // Validate the field if it's a number
    if (typeof value === 'number' && value > 0) {
      const validationResult = await validateField('dimensions', updates, boxParams);

      if (validationResult && !validationResult.isValid) {
        const fieldErrors = getFieldErrors(field);
        if (fieldErrors.length > 0) {
          screenReader.announceError(`Invalid ${field}: ${fieldErrors[0]}`);
        }
      }
    }

    // Update the dimensions
    dispatch(updateDimensions(updates));

    // Add to history for significant changes
    if (typeof value === 'number') {
      dispatch(addHistoryEntry({
        params: { ...boxParams, dimensions: updates },
        action: `Updated ${field} to ${value}${updates.unit}`,
        actionType: 'manual',
      }));
    }
  }, [dispatch, boxParams, dimensions, validateField, getFieldErrors]);

  // Handle manual geometry generation
  const handleGenerateGeometry = useCallback(async () => {
    if (!boxParams || !isValidForGeneration) {
      screenReader.announceError('Invalid parameters for geometry generation');
      return;
    }

    await generateGeometry();
  }, [boxParams, isValidForGeneration, generateGeometry]);

  // Unit conversion helper
  const convertDimensions = useCallback((targetUnit: Dimensions['unit']) => {
    if (!boxParams || dimensions.unit === targetUnit) return;

    const conversionFactors = {
      mm: { mm: 1, cm: 0.1, in: 0.0393701 },
      cm: { mm: 10, cm: 1, in: 0.393701 },
      in: { mm: 25.4, cm: 2.54, in: 1 },
    };

    const factor = conversionFactors[dimensions.unit][targetUnit];

    const convertedDimensions = {
      width: Math.round(dimensions.width * factor * 100) / 100,
      height: Math.round(dimensions.height * factor * 100) / 100,
      depth: Math.round(dimensions.depth * factor * 100) / 100,
      unit: targetUnit,
    };

    dispatch(updateDimensions(convertedDimensions));

    screenReader.announce(
      `Converted dimensions to ${targetUnit}: ${convertedDimensions.width} × ${convertedDimensions.height} × ${convertedDimensions.depth}`
    );

    dispatch(addHistoryEntry({
      params: { ...boxParams, dimensions: convertedDimensions },
      action: `Converted units to ${targetUnit}`,
      actionType: 'manual',
    }));
  }, [dispatch, boxParams, dimensions]);

  const unitOptions = [
    { value: 'mm', label: 'Millimeters (mm)', description: 'Metric system - recommended for precision' },
    { value: 'cm', label: 'Centimeters (cm)', description: 'Metric system - larger measurements' },
    { value: 'in', label: 'Inches (in)', description: 'Imperial system' },
  ];

  // Calculate additional metrics
  const volume = dimensions.width * dimensions.height * dimensions.depth;
  const surfaceArea = 2 * (
    dimensions.width * dimensions.height +
    dimensions.width * dimensions.depth +
    dimensions.height * dimensions.depth
  );

  // Get validation results
  const dimensionErrors = getFieldErrors('dimensions');
  const dimensionWarnings = getFieldWarnings('dimensions');

  // Announce geometry statistics when they change
  useEffect(() => {
    if (geometryStats) {
      screenReader.announce(
        `Geometry updated: ${geometryStats.faceCount} faces, ${geometryStats.materialUtilization}% material utilization`
      );
    }
  }, [geometryStats?.totalArea]); // Only announce when significant changes occur

  return (
    <div className={`enhanced-dimensions-panel ${className}`}>
      <div className="panel-header">
        <h3>Box Dimensions</h3>
        <div className="panel-status">
          <div className="status-indicators">
            {dimensionErrors.length > 0 && (
              <span className="status-indicator status-indicator--error" aria-label="Validation errors">
                ⚠️ {dimensionErrors.length}
              </span>
            )}
            {dimensionErrors.length === 0 && dimensionWarnings.length > 0 && (
              <span className="status-indicator status-indicator--warning" aria-label="Validation warnings">
                ⚠️ {dimensionWarnings.length}
              </span>
            )}
            {isValid && dimensionErrors.length === 0 && (
              <span className="status-indicator status-indicator--success" aria-label="Valid dimensions">
                ✓
              </span>
            )}
          </div>

          {needsRegeneration && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleGenerateGeometry}
              loading={isGenerating}
              disabled={!isValidForGeneration}
              title="Generate 3D geometry from current dimensions"
            >
              {isGenerating ? 'Generating...' : 'Generate'}
            </Button>
          )}
        </div>
      </div>

      <div className="panel-content">
        {/* Unit Selection with Conversion */}
        <div className="form-row">
          <Select
            id="dimensions-unit"
            label="Measurement Unit"
            value={dimensions.unit}
            options={unitOptions}
            onChange={(newUnit) => convertDimensions(newUnit as Dimensions['unit'])}
            helpText="Choose your preferred measurement system"
          />
        </div>

        {/* Dimension Inputs */}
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
            error={getFieldErrors('width')[0]}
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
            error={getFieldErrors('height')[0]}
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
            error={getFieldErrors('depth')[0]}
            helpText="Internal depth of the box"
            aria-describedby="dimensions-help"
          />
        </div>

        {/* Quick Dimension Presets */}
        <div className="dimension-presets">
          <h4>Common Sizes</h4>
          <div className="preset-buttons">
            {[
              { name: 'Small', dimensions: { width: 50, height: 50, depth: 50 } },
              { name: 'Medium', dimensions: { width: 100, height: 100, depth: 100 } },
              { name: 'Large', dimensions: { width: 200, height: 150, depth: 100 } },
              { name: 'Business Card', dimensions: { width: 90, height: 55, depth: 20 } },
              { name: 'iPhone Box', dimensions: { width: 130, height: 60, depth: 25 } },
            ].map((preset) => (
              <button
                key={preset.name}
                type="button"
                className="preset-button"
                onClick={() => {
                  const updates = { ...preset.dimensions, unit: dimensions.unit };
                  dispatch(updateDimensions(updates));
                  dispatch(addHistoryEntry({
                    params: { ...boxParams!, dimensions: updates },
                    action: `Applied ${preset.name} preset`,
                    actionType: 'manual',
                  }));
                  screenReader.announce(`Applied ${preset.name} preset dimensions`);
                }}
              >
                {preset.name}
                <span className="preset-dimensions">
                  {preset.dimensions.width}×{preset.dimensions.height}×{preset.dimensions.depth}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Calculated Properties */}
        <div className="calculated-properties">
          <h4>Calculated Properties</h4>
          <div className="properties-grid">
            <div className="property">
              <span className="property-label">Volume:</span>
              <span className="property-value">
                {volume.toFixed(1)} {dimensions.unit}³
              </span>
            </div>

            <div className="property">
              <span className="property-label">Surface Area:</span>
              <span className="property-value">
                {surfaceArea.toFixed(1)} {dimensions.unit}²
              </span>
            </div>

            <div className="property">
              <span className="property-label">Aspect Ratio:</span>
              <span className="property-value">
                {(dimensions.width / dimensions.height).toFixed(2)} : 1
              </span>
            </div>

            {geometryStats && (
              <>
                <div className="property">
                  <span className="property-label">Material Usage:</span>
                  <span className="property-value">
                    {geometryStats.materialUtilization}%
                  </span>
                </div>

                <div className="property">
                  <span className="property-label">Est. Cut Time:</span>
                  <span className="property-value">
                    {geometryStats.estimatedCutTime} min
                  </span>
                </div>

                <div className="property">
                  <span className="property-label">Total Area:</span>
                  <span className="property-value">
                    {geometryStats.totalArea} {dimensions.unit}²
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Validation Messages */}
        {dimensionErrors.length > 0 && (
          <div className="validation-errors" role="alert">
            <h4>Dimension Errors</h4>
            <ul>
              {dimensionErrors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {dimensionWarnings.length > 0 && (
          <div className="validation-warnings">
            <h4>Recommendations</h4>
            <ul>
              {dimensionWarnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <div id="dimensions-help" className="help-text">
          Enter the internal dimensions of your box. Geometry will be automatically generated as you make changes.
          {needsRegeneration && ' Click Generate to update the 3D preview.'}
        </div>
      </div>
    </div>
  );
};

export default EnhancedDimensionsPanel;