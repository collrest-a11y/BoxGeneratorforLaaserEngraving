import React, { useCallback, useMemo } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateMaterial } from '@/store/slices/boxParamsSlice';
import { validateBoxParameters } from '@/store/slices/geometrySlice';
import NumberInput from '../controls/NumberInput';
import Select from '../controls/Select';
import type { MaterialProperties } from '@/types/boxParams';

interface MaterialsPanelProps {
  className?: string;
}

export const MaterialsPanel: React.FC<MaterialsPanelProps> = ({
  className = '',
}) => {
  const dispatch = useAppDispatch();
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const { validation } = useAppSelector(state => state.geometry);

  const material = boxParams?.material || {
    thickness: 3,
    type: 'plywood' as const,
    kerf: 0.1,
  };

  const handleMaterialChange = useCallback((field: keyof MaterialProperties) => (value: number | string) => {
    const updates = { [field]: value };
    dispatch(updateMaterial(updates));

    // Trigger validation after a brief delay
    if (boxParams) {
      setTimeout(() => {
        dispatch(validateBoxParameters({ boxParams: { ...boxParams, material: { ...material, ...updates } } }));
      }, 300);
    }
  }, [dispatch, boxParams, material]);

  // Material type options with descriptions and recommended settings
  const materialOptions = useMemo(() => [
    {
      value: 'plywood',
      label: 'Plywood',
      description: 'Strong, stable, good for structural boxes'
    },
    {
      value: 'acrylic',
      label: 'Acrylic',
      description: 'Clear or colored plastic, precise cutting'
    },
    {
      value: 'mdf',
      label: 'MDF (Medium Density Fiberboard)',
      description: 'Smooth surface, good for detailed work'
    },
    {
      value: 'cardboard',
      label: 'Cardboard',
      description: 'Lightweight, inexpensive prototyping'
    },
    {
      value: 'custom',
      label: 'Custom Material',
      description: 'Define your own material properties'
    }
  ], []);

  // Get recommended settings for material type
  const recommendedSettings = useMemo(() => {
    const settings: Record<string, { thickness: number[]; kerf: number; description: string }> = {
      plywood: {
        thickness: [3, 4, 6, 9, 12],
        kerf: 0.15,
        description: 'Typical laser settings for plywood. Kerf varies with laser power and speed.'
      },
      acrylic: {
        thickness: [3, 4, 5, 6, 8, 10],
        kerf: 0.1,
        description: 'Acrylic cuts very cleanly with minimal kerf. Higher precision possible.'
      },
      mdf: {
        thickness: [3, 6, 9, 12, 15],
        kerf: 0.2,
        description: 'MDF tends to have slightly wider kerf due to burning. Sand cut edges.'
      },
      cardboard: {
        thickness: [1.5, 2, 3, 4],
        kerf: 0.05,
        description: 'Very thin kerf for cardboard. Watch for charring on cut edges.'
      },
      custom: {
        thickness: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15],
        kerf: 0.1,
        description: 'Test cut a small piece to determine accurate kerf for your material.'
      }
    };
    return settings[material.type] || settings.custom;
  }, [material.type]);

  // Auto-update kerf when material type changes
  const handleMaterialTypeChange = useCallback((type: string) => {
    const updates = {
      type: type as MaterialProperties['type'],
      kerf: recommendedSettings.kerf
    };
    dispatch(updateMaterial(updates));

    if (boxParams) {
      setTimeout(() => {
        dispatch(validateBoxParameters({ boxParams: { ...boxParams, material: { ...material, ...updates } } }));
      }, 300);
    }
  }, [dispatch, boxParams, material, recommendedSettings.kerf]);

  // Validation errors for specific fields
  const getFieldError = (field: string): string | undefined => {
    return validation.errors.find(error => error.toLowerCase().includes(field));
  };

  const hasValidationWarnings = validation.warnings.length > 0;
  const hasValidationErrors = validation.errors.length > 0;

  // Calculate material volume and cost estimation
  const dimensions = boxParams?.dimensions;
  const estimatedMaterialArea = dimensions ? (
    2 * (dimensions.width * dimensions.height + dimensions.width * dimensions.depth + dimensions.height * dimensions.depth)
  ) * 1.2 : 0; // 20% waste factor

  return (
    <div className={`materials-panel ${className}`}>
      <div className="panel-header">
        <h3>Material Properties</h3>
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
            <span className="status-indicator status-indicator--success" aria-label="Valid material properties">
              ✓
            </span>
          )}
        </div>
      </div>

      <div className="panel-content">
        <div className="form-row">
          <Select
            id="material-type"
            label="Material Type"
            value={material.type}
            options={materialOptions}
            onChange={handleMaterialTypeChange}
            helpText="Choose the material you'll be cutting"
          />
        </div>

        <div className="form-grid form-grid--2-col">
          <NumberInput
            id="material-thickness"
            label="Material Thickness"
            value={material.thickness}
            onChange={handleMaterialChange('thickness')}
            min={0.1}
            max={50}
            step={0.1}
            unit="mm"
            precision={1}
            error={getFieldError('thickness')}
            helpText="Actual thickness of your material"
          />

          <NumberInput
            id="material-kerf"
            label="Laser Kerf"
            value={material.kerf}
            onChange={handleMaterialChange('kerf')}
            min={0.01}
            max={1}
            step={0.01}
            unit="mm"
            precision={2}
            error={getFieldError('kerf')}
            helpText="Width of material removed by laser cutting"
          />
        </div>

        {/* Material Recommendations */}
        <div className="material-recommendations">
          <h4>Recommended Settings for {materialOptions.find(opt => opt.value === material.type)?.label}</h4>

          <div className="recommendation-grid">
            <div className="recommendation">
              <span className="recommendation-label">Common Thicknesses:</span>
              <div className="thickness-chips">
                {recommendedSettings.thickness.map(thickness => (
                  <button
                    key={thickness}
                    type="button"
                    className={`thickness-chip ${material.thickness === thickness ? 'active' : ''}`}
                    onClick={() => handleMaterialChange('thickness')(thickness)}
                  >
                    {thickness}mm
                  </button>
                ))}
              </div>
            </div>

            <div className="recommendation">
              <span className="recommendation-label">Recommended Kerf:</span>
              <span className="recommendation-value">
                {recommendedSettings.kerf}mm
                <button
                  type="button"
                  className="apply-recommendation"
                  onClick={() => handleMaterialChange('kerf')(recommendedSettings.kerf)}
                  disabled={material.kerf === recommendedSettings.kerf}
                >
                  Apply
                </button>
              </span>
            </div>
          </div>

          <div className="recommendation-description">
            {recommendedSettings.description}
          </div>
        </div>

        {/* Material Calculations */}
        {dimensions && (
          <div className="material-calculations">
            <h4>Material Requirements</h4>
            <div className="calculation-grid">
              <div className="calculation">
                <span className="calculation-label">Estimated Sheet Area:</span>
                <span className="calculation-value">
                  {estimatedMaterialArea.toFixed(0)} {dimensions.unit}²
                  {dimensions.unit !== 'mm' && (
                    <span className="calculation-conversion">
                      ({(estimatedMaterialArea * Math.pow(dimensions.unit === 'cm' ? 10 : 25.4, 2) / 100).toFixed(0)} cm²)
                    </span>
                  )}
                </span>
              </div>

              <div className="calculation">
                <span className="calculation-label">Material Volume:</span>
                <span className="calculation-value">
                  {(estimatedMaterialArea * material.thickness).toFixed(1)} {dimensions.unit}³
                </span>
              </div>

              <div className="calculation">
                <span className="calculation-label">Joint Tolerance:</span>
                <span className="calculation-value">
                  ±{(material.kerf / 2).toFixed(2)}mm per joint
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Validation Messages */}
        {hasValidationErrors && (
          <div className="validation-errors" role="alert">
            <h4>Material Validation Errors</h4>
            <ul>
              {validation.errors.filter(error =>
                error.toLowerCase().includes('material') ||
                error.toLowerCase().includes('thickness') ||
                error.toLowerCase().includes('kerf')
              ).map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {hasValidationWarnings && (
          <div className="validation-warnings">
            <h4>Material Recommendations</h4>
            <ul>
              {validation.warnings.filter(warning =>
                warning.toLowerCase().includes('material') ||
                warning.toLowerCase().includes('thickness') ||
                warning.toLowerCase().includes('kerf')
              ).map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="help-text">
          Material properties affect joint calculations and cutting accuracy. Test cut a small piece to verify kerf width for your specific laser settings.
        </div>
      </div>
    </div>
  );
};

export default MaterialsPanel;