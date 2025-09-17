/**
 * Export format selection component with software compatibility
 */

import React from 'react';
import { EXPORT_FORMATS } from '@/utils/exportEngine';
import { LASER_SOFTWARE_PROFILES } from '@/utils/layerManager';
import { Select } from '@/components/ui/controls/Select';

interface ExportFormatSelectorProps {
  selectedFormat: 'svg' | 'dxf' | 'pdf';
  onFormatChange: (format: 'svg' | 'dxf' | 'pdf') => void;
  softwareProfileId: string;
  onSoftwareProfileChange: (profileId: string) => void;
}

export const ExportFormatSelector: React.FC<ExportFormatSelectorProps> = ({
  selectedFormat,
  onFormatChange,
  softwareProfileId,
  onSoftwareProfileChange,
}) => {
  const formatOptions = Object.entries(EXPORT_FORMATS).map(([key, format]) => ({
    value: key,
    label: format.name,
    description: `${format.extension.toUpperCase()} format${format.supportsLayers ? ' (supports layers)' : ''}`,
  }));

  const softwareOptions = [
    { value: '', label: 'Generic (no optimization)', description: 'Standard export without software-specific optimizations' },
    ...LASER_SOFTWARE_PROFILES.map(profile => ({
      value: profile.id,
      label: profile.name,
      description: `Optimized for ${profile.name} - prefers ${profile.preferredFormat.toUpperCase()}`,
    })),
  ];

  const selectedSoftware = LASER_SOFTWARE_PROFILES.find(p => p.id === softwareProfileId);

  return (
    <div className="export-format-selector">
      <div className="export-format-selector__header">
        <h4>Export Format</h4>
        <p>Choose the output format and target laser software for optimal compatibility.</p>
      </div>

      <div className="export-format-selector__fields">
        {/* Software Profile Selection */}
        <div className="field-group">
          <label htmlFor="software-profile">Target Laser Software</label>
          <Select
            id="software-profile"
            value={softwareProfileId}
            onChange={onSoftwareProfileChange}
            options={softwareOptions}
            placeholder="Select laser software..."
          />
          {selectedSoftware && (
            <div className="field-help">
              <div className="software-info">
                <div className="software-info__features">
                  <span className="feature">Max layers: {selectedSoftware.maxLayers}</span>
                  <span className="feature">Preferred: {selectedSoftware.preferredFormat.toUpperCase()}</span>
                  {selectedSoftware.features.variablePower && (
                    <span className="feature">Variable power</span>
                  )}
                  {selectedSoftware.features.camera && (
                    <span className="feature">Camera support</span>
                  )}
                </div>
                {selectedSoftware.website && (
                  <a href={selectedSoftware.website} target="_blank" rel="noopener noreferrer" className="software-link">
                    Learn more about {selectedSoftware.name}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Format Selection */}
        <div className="field-group">
          <label htmlFor="export-format">File Format</label>
          <Select
            id="export-format"
            value={selectedFormat}
            onChange={onFormatChange}
            options={formatOptions}
          />
          <div className="field-help">
            <div className="format-details">
              {EXPORT_FORMATS[selectedFormat] && (
                <>
                  <div className="format-details__description">
                    <strong>{EXPORT_FORMATS[selectedFormat].name}</strong>
                    <br />
                    {selectedFormat === 'svg' && 'Vector format ideal for laser cutting with precise control over line types and colors. Supports layers and is compatible with most laser software.'}
                    {selectedFormat === 'dxf' && 'CAD format excellent for professional workflows. Compatible with AutoCAD, Fusion 360, and other engineering software.'}
                    {selectedFormat === 'pdf' && 'Print-ready format with multiple pages and cut guides. Perfect for documentation and manual cutting layouts.'}
                  </div>
                  <div className="format-details__features">
                    <span className={`feature ${EXPORT_FORMATS[selectedFormat].supportsLayers ? 'supported' : 'not-supported'}`}>
                      {EXPORT_FORMATS[selectedFormat].supportsLayers ? '✓' : '✗'} Layer separation
                    </span>
                    <span className={`feature ${EXPORT_FORMATS[selectedFormat].supportsKerf ? 'supported' : 'not-supported'}`}>
                      {EXPORT_FORMATS[selectedFormat].supportsKerf ? '✓' : '✗'} Kerf compensation
                    </span>
                    {EXPORT_FORMATS[selectedFormat].maxDimensions && (
                      <span className="feature">
                        Max size: {EXPORT_FORMATS[selectedFormat].maxDimensions!.width}×{EXPORT_FORMATS[selectedFormat].maxDimensions!.height}mm
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Compatibility Warning */}
        {selectedSoftware && !selectedSoftware.supportedFormats.includes(selectedFormat) && (
          <div className="compatibility-warning">
            <div className="warning-icon">⚠️</div>
            <div className="warning-content">
              <strong>Format Compatibility Warning</strong>
              <p>
                {selectedSoftware.name} may not support {selectedFormat.toUpperCase()} format optimally.
                Recommended format: <strong>{selectedSoftware.preferredFormat.toUpperCase()}</strong>
              </p>
              <button
                type="button"
                className="warning-action"
                onClick={() => onFormatChange(selectedSoftware.preferredFormat as 'svg' | 'dxf' | 'pdf')}
              >
                Switch to {selectedSoftware.preferredFormat.toUpperCase()}
              </button>
            </div>
          </div>
        )}

        {/* Format Recommendations */}
        <div className="format-recommendations">
          <h5>Format Recommendations</h5>
          <div className="recommendations-list">
            <div className="recommendation">
              <strong>SVG:</strong> Best for most laser software (LightBurn, LaserGRBL). Supports colors and layers.
            </div>
            <div className="recommendation">
              <strong>DXF:</strong> Ideal for CAD workflows and professional fabrication shops.
            </div>
            <div className="recommendation">
              <strong>PDF:</strong> Perfect for documentation, print layouts, and manual cutting guides.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};