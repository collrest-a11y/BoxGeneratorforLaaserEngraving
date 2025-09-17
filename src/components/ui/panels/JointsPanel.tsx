import React, { useCallback, useMemo } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateJoints } from '@/store/slices/boxParamsSlice';
import { validateBoxParameters } from '@/store/slices/geometrySlice';
import NumberInput from '../controls/NumberInput';
import Select from '../controls/Select';
import Button from '../controls/Button';
import type { JointSettings } from '@/types/boxParams';

interface JointsPanelProps {
  className?: string;
}

export const JointsPanel: React.FC<JointsPanelProps> = ({
  className = '',
}) => {
  const dispatch = useAppDispatch();
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const { validation } = useAppSelector(state => state.geometry);

  const joints = boxParams?.joints || {
    type: 'finger' as const,
    fingerWidth: 10,
  };

  const material = boxParams?.material;
  const dimensions = boxParams?.dimensions;

  const handleJointChange = useCallback((field: keyof JointSettings) => (value: number | string) => {
    const updates = { [field]: value };
    dispatch(updateJoints(updates));

    // Trigger validation after a brief delay
    if (boxParams) {
      setTimeout(() => {
        dispatch(validateBoxParameters({ boxParams: { ...boxParams, joints: { ...joints, ...updates } } }));
      }, 300);
    }
  }, [dispatch, boxParams, joints]);

  // Joint type options with descriptions
  const jointTypeOptions = useMemo(() => [
    {
      value: 'finger',
      label: 'Finger Joints',
      description: 'Interlocking fingers - strong and precise'
    },
    {
      value: 'tab',
      label: 'Tab Joints',
      description: 'Simple tabs and slots - easier assembly'
    },
    {
      value: 'living_hinge',
      label: 'Living Hinge',
      description: 'Flexible connection for fold-up boxes'
    },
    {
      value: 'custom',
      label: 'Custom Joints',
      description: 'Define your own joint parameters'
    }
  ], []);

  // Calculate recommended finger joint parameters
  const fingerRecommendations = useMemo(() => {
    if (!material || !dimensions) return null;

    const avgDimension = (dimensions.width + dimensions.height + dimensions.depth) / 3;
    const materialThickness = material.thickness;

    // Recommended finger width: 2-4x material thickness, but proportional to box size
    const minFingerWidth = Math.max(materialThickness * 2, 3);
    const maxFingerWidth = Math.min(materialThickness * 4, avgDimension / 8);
    const recommendedFingerWidth = Math.max(minFingerWidth, Math.min(maxFingerWidth, 10));

    // Calculate finger count for each dimension
    const calculateFingerCount = (length: number, fingerWidth: number) => {
      const fingerCount = Math.floor(length / (fingerWidth * 2));
      return Math.max(1, fingerCount);
    };

    return {
      recommendedFingerWidth,
      minFingerWidth,
      maxFingerWidth,
      fingerCounts: {
        width: calculateFingerCount(dimensions.width, recommendedFingerWidth),
        height: calculateFingerCount(dimensions.height, recommendedFingerWidth),
        depth: calculateFingerCount(dimensions.depth, recommendedFingerWidth),
      }
    };
  }, [material, dimensions]);

  // Tab joint recommendations
  const tabRecommendations = useMemo(() => {
    if (!material || !dimensions) return null;

    const materialThickness = material.thickness;
    const recommendedTabWidth = Math.max(materialThickness * 3, 8);
    const recommendedTabHeight = materialThickness * 0.8; // Slightly less than thickness for easy fit

    return {
      recommendedTabWidth,
      recommendedTabHeight,
      maxTabWidth: Math.min(dimensions.width, dimensions.height, dimensions.depth) / 4,
    };
  }, [material, dimensions]);

  // Apply recommended settings
  const applyRecommendedSettings = useCallback(() => {
    if (joints.type === 'finger' && fingerRecommendations) {
      dispatch(updateJoints({
        fingerWidth: fingerRecommendations.recommendedFingerWidth
      }));
    } else if (joints.type === 'tab' && tabRecommendations) {
      dispatch(updateJoints({
        tabWidth: tabRecommendations.recommendedTabWidth,
        tabHeight: tabRecommendations.recommendedTabHeight
      }));
    }
  }, [dispatch, joints.type, fingerRecommendations, tabRecommendations]);

  // Validation errors for specific fields
  const getFieldError = (field: string): string | undefined => {
    return validation.errors.find(error => error.toLowerCase().includes(field));
  };

  const hasValidationWarnings = validation.warnings.length > 0;
  const hasValidationErrors = validation.errors.length > 0;

  return (
    <div className={`joints-panel ${className}`}>
      <div className="panel-header">
        <h3>Joint Configuration</h3>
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
            <span className="status-indicator status-indicator--success" aria-label="Valid joint configuration">
              ✓
            </span>
          )}
        </div>
      </div>

      <div className="panel-content">
        <div className="form-row">
          <Select
            id="joint-type"
            label="Joint Type"
            value={joints.type}
            options={jointTypeOptions}
            onChange={handleJointChange('type')}
            helpText="Choose how box parts will connect together"
          />
        </div>

        {/* Finger Joint Settings */}
        {joints.type === 'finger' && (
          <div className="joint-settings">
            <div className="settings-header">
              <h4>Finger Joint Settings</h4>
              {fingerRecommendations && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={applyRecommendedSettings}
                >
                  Apply Recommended
                </Button>
              )}
            </div>

            <div className="form-row">
              <NumberInput
                id="finger-width"
                label="Finger Width"
                value={joints.fingerWidth || 10}
                onChange={handleJointChange('fingerWidth')}
                min={fingerRecommendations?.minFingerWidth || 1}
                max={fingerRecommendations?.maxFingerWidth || 50}
                step={0.1}
                unit="mm"
                precision={1}
                error={getFieldError('finger')}
                helpText="Width of each interlocking finger"
              />
            </div>

            {fingerRecommendations && (
              <div className="joint-analysis">
                <h5>Joint Analysis</h5>
                <div className="analysis-grid">
                  <div className="analysis-item">
                    <span className="analysis-label">Recommended Width:</span>
                    <span className="analysis-value">
                      {fingerRecommendations.recommendedFingerWidth.toFixed(1)}mm
                    </span>
                  </div>

                  <div className="analysis-item">
                    <span className="analysis-label">Finger Count (W×H×D):</span>
                    <span className="analysis-value">
                      {fingerRecommendations.fingerCounts.width} × {fingerRecommendations.fingerCounts.height} × {fingerRecommendations.fingerCounts.depth}
                    </span>
                  </div>

                  <div className="analysis-item">
                    <span className="analysis-label">Strength Rating:</span>
                    <span className="analysis-value">
                      {joints.fingerWidth && joints.fingerWidth >= fingerRecommendations.recommendedFingerWidth * 0.8 ? 'Strong' : 'Moderate'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab Joint Settings */}
        {joints.type === 'tab' && (
          <div className="joint-settings">
            <div className="settings-header">
              <h4>Tab Joint Settings</h4>
              {tabRecommendations && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={applyRecommendedSettings}
                >
                  Apply Recommended
                </Button>
              )}
            </div>

            <div className="form-grid form-grid--2-col">
              <NumberInput
                id="tab-width"
                label="Tab Width"
                value={joints.tabWidth || 15}
                onChange={handleJointChange('tabWidth')}
                min={3}
                max={tabRecommendations?.maxTabWidth || 50}
                step={0.1}
                unit="mm"
                precision={1}
                error={getFieldError('tab')}
                helpText="Width of each tab"
              />

              <NumberInput
                id="tab-height"
                label="Tab Height"
                value={joints.tabHeight || (material?.thickness ? material.thickness * 0.8 : 2.4)}
                onChange={handleJointChange('tabHeight')}
                min={0.5}
                max={material?.thickness || 10}
                step={0.1}
                unit="mm"
                precision={1}
                error={getFieldError('tab')}
                helpText="Height of tabs (usually slightly less than material thickness)"
              />
            </div>

            {tabRecommendations && (
              <div className="joint-analysis">
                <h5>Joint Analysis</h5>
                <div className="analysis-grid">
                  <div className="analysis-item">
                    <span className="analysis-label">Recommended Tab Width:</span>
                    <span className="analysis-value">
                      {tabRecommendations.recommendedTabWidth.toFixed(1)}mm
                    </span>
                  </div>

                  <div className="analysis-item">
                    <span className="analysis-label">Recommended Tab Height:</span>
                    <span className="analysis-value">
                      {tabRecommendations.recommendedTabHeight.toFixed(1)}mm
                    </span>
                  </div>

                  <div className="analysis-item">
                    <span className="analysis-label">Fit Type:</span>
                    <span className="analysis-value">
                      {joints.tabHeight && material && joints.tabHeight < material.thickness ? 'Loose Fit' : 'Snug Fit'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Living Hinge Settings */}
        {joints.type === 'living_hinge' && (
          <div className="joint-settings">
            <h4>Living Hinge Settings</h4>
            <div className="hinge-info">
              <p>Living hinges create flexible connections between panels, allowing the box to be folded from a single piece.</p>
              <ul>
                <li>Best for thin materials (≤3mm)</li>
                <li>Requires careful kerf width calculation</li>
                <li>Creates foldable box designs</li>
              </ul>
            </div>

            {material && material.thickness > 3 && (
              <div className="warning">
                ⚠️ Living hinges work best with materials 3mm or thinner. Current material is {material.thickness}mm thick.
              </div>
            )}
          </div>
        )}

        {/* Custom Joint Settings */}
        {joints.type === 'custom' && (
          <div className="joint-settings">
            <h4>Custom Joint Settings</h4>
            <div className="custom-info">
              <p>Custom joints allow you to define your own connection method. You'll need to manually specify joint parameters.</p>
            </div>
          </div>
        )}

        {/* Validation Messages */}
        {hasValidationErrors && (
          <div className="validation-errors" role="alert">
            <h4>Joint Validation Errors</h4>
            <ul>
              {validation.errors.filter(error =>
                error.toLowerCase().includes('joint') ||
                error.toLowerCase().includes('finger') ||
                error.toLowerCase().includes('tab')
              ).map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {hasValidationWarnings && (
          <div className="validation-warnings">
            <h4>Joint Recommendations</h4>
            <ul>
              {validation.warnings.filter(warning =>
                warning.toLowerCase().includes('joint') ||
                warning.toLowerCase().includes('finger') ||
                warning.toLowerCase().includes('tab')
              ).map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="help-text">
          Joint configuration affects how strong and precise your box connections will be. Finger joints provide the strongest connection, while tabs are easier to assemble.
        </div>
      </div>
    </div>
  );
};

export default JointsPanel;