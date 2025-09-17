/**
 * Export settings configuration component
 */

import React from 'react';
import type { ExportOptions } from '@/utils/exportEngine';
import { MATERIAL_PRESETS } from '@/utils/materialPresets';
import { Select } from '@/components/ui/controls/Select';
import { NumberInput } from '@/components/ui/controls/NumberInput';

interface ExportSettingsProps {
  options: ExportOptions;
  onOptionsChange: (newOptions: Partial<ExportOptions>) => void;
  materialPresetId: string;
  onMaterialPresetChange: (presetId: string) => void;
}

export const ExportSettings: React.FC<ExportSettingsProps> = ({
  options,
  onOptionsChange,
  materialPresetId,
  onMaterialPresetChange,
}) => {
  const materialOptions = [
    { value: '', label: 'Custom Material', description: 'Use geometry material settings' },
    ...MATERIAL_PRESETS.map(preset => ({
      value: preset.id,
      label: preset.name,
      description: `${preset.thickness}mm ${preset.type}, kerf: ${preset.kerf}mm`,
    })),
  ];

  const unitOptions = [
    { value: 'mm', label: 'Millimeters (mm)' },
    { value: 'inch', label: 'Inches (in)' },
  ];

  const orientationOptions = [
    { value: 'auto', label: 'Auto (optimize for content)' },
    { value: 'portrait', label: 'Portrait' },
    { value: 'landscape', label: 'Landscape' },
  ];

  const kerfOptions = [
    { value: 'outside', label: 'Outside (parts grow larger)' },
    { value: 'inside', label: 'Inside (parts shrink smaller)' },
    { value: 'none', label: 'No compensation' },
  ];

  const selectedMaterial = MATERIAL_PRESETS.find(p => p.id === materialPresetId);

  return (
    <div className="export-settings">
      <div className="export-settings__header">
        <h4>Export Settings</h4>
        <p>Configure layout, precision, and material-specific options.</p>
      </div>

      <div className="export-settings__sections">
        {/* Material Settings */}
        <section className="settings-section">
          <h5>Material & Kerf Compensation</h5>

          <div className="field-group">
            <label htmlFor="material-preset">Material Preset</label>
            <Select
              id="material-preset"
              value={materialPresetId}
              onChange={onMaterialPresetChange}
              options={materialOptions}
              placeholder="Select material preset..."
            />
            {selectedMaterial && (
              <div className="field-help">
                <div className="material-info">
                  <div className="material-info__properties">
                    <span>Thickness: {selectedMaterial.thickness}mm</span>
                    <span>Kerf: {selectedMaterial.kerf}mm</span>
                    <span>Min feature: {selectedMaterial.minFeatureSize}mm</span>
                  </div>
                  <div className="material-info__cutting">
                    <span>Speed: {selectedMaterial.maxCutSpeed} mm/min</span>
                    <span>Power: {selectedMaterial.recommendedPower}%</span>
                    <span>Edge quality: {selectedMaterial.cuttingProfile.edgeQuality}</span>
                  </div>
                  {selectedMaterial.description && (
                    <div className="material-info__description">
                      {selectedMaterial.description}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="field-row">
            <div className="field-group">
              <label htmlFor="apply-kerf">
                <input
                  type="checkbox"
                  id="apply-kerf"
                  checked={options.applyKerf}
                  onChange={(e) => onOptionsChange({ applyKerf: e.target.checked })}
                />
                Apply kerf compensation
              </label>
              <div className="field-help">
                Adjusts part dimensions to account for laser beam width
              </div>
            </div>

            {options.applyKerf && (
              <div className="field-group">
                <label htmlFor="kerf-method">Compensation Method</label>
                <Select
                  id="kerf-method"
                  value={options.kerfMethod}
                  onChange={(method) => onOptionsChange({ kerfMethod: method as 'inside' | 'outside' | 'none' })}
                  options={kerfOptions}
                />
              </div>
            )}
          </div>
        </section>

        {/* Layout Settings */}
        <section className="settings-section">
          <h5>Layout & Spacing</h5>

          <div className="field-row">
            <div className="field-group">
              <label htmlFor="spacing">Part Spacing</label>
              <NumberInput
                id="spacing"
                value={options.spacing}
                onChange={(value) => onOptionsChange({ spacing: value })}
                min={0}
                max={50}
                step={0.5}
                unit="mm"
              />
              <div className="field-help">Distance between parts in layout</div>
            </div>

            <div className="field-group">
              <label htmlFor="orientation">Page Orientation</label>
              <Select
                id="orientation"
                value={options.orientation}
                onChange={(orientation) => onOptionsChange({ orientation: orientation as 'auto' | 'portrait' | 'landscape' })}
                options={orientationOptions}
              />
            </div>
          </div>

          <div className="field-group">
            <label>Margins</label>
            <div className="margins-grid">
              <div className="margin-field">
                <label htmlFor="margin-top">Top</label>
                <NumberInput
                  id="margin-top"
                  value={options.margins.top}
                  onChange={(value) => onOptionsChange({
                    margins: { ...options.margins, top: value }
                  })}
                  min={0}
                  max={50}
                  step={0.5}
                  unit="mm"
                />
              </div>
              <div className="margin-field">
                <label htmlFor="margin-right">Right</label>
                <NumberInput
                  id="margin-right"
                  value={options.margins.right}
                  onChange={(value) => onOptionsChange({
                    margins: { ...options.margins, right: value }
                  })}
                  min={0}
                  max={50}
                  step={0.5}
                  unit="mm"
                />
              </div>
              <div className="margin-field">
                <label htmlFor="margin-bottom">Bottom</label>
                <NumberInput
                  id="margin-bottom"
                  value={options.margins.bottom}
                  onChange={(value) => onOptionsChange({
                    margins: { ...options.margins, bottom: value }
                  })}
                  min={0}
                  max={50}
                  step={0.5}
                  unit="mm"
                />
              </div>
              <div className="margin-field">
                <label htmlFor="margin-left">Left</label>
                <NumberInput
                  id="margin-left"
                  value={options.margins.left}
                  onChange={(value) => onOptionsChange({
                    margins: { ...options.margins, left: value }
                  })}
                  min={0}
                  max={50}
                  step={0.5}
                  unit="mm"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Quality & Features */}
        <section className="settings-section">
          <h5>Quality & Features</h5>

          <div className="field-row">
            <div className="field-group">
              <label htmlFor="precision">Coordinate Precision</label>
              <NumberInput
                id="precision"
                value={options.precision}
                onChange={(value) => onOptionsChange({ precision: value })}
                min={0}
                max={6}
                step={1}
                unit="decimal places"
              />
              <div className="field-help">
                Higher precision = larger files. Use 2-3 for most applications.
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="units">Units</label>
              <Select
                id="units"
                value={options.units}
                onChange={(units) => onOptionsChange({ units: units as 'mm' | 'inch' })}
                options={unitOptions}
              />
            </div>
          </div>

          <div className="field-group">
            <div className="checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={options.separateLayers}
                  onChange={(e) => onOptionsChange({ separateLayers: e.target.checked })}
                />
                Separate layers for different operations
              </label>
              <div className="field-help">
                Creates separate layers for cutting, scoring, and engraving
              </div>
            </div>

            <div className="checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={options.includeGuides}
                  onChange={(e) => onOptionsChange({ includeGuides: e.target.checked })}
                />
                Include assembly guides
              </label>
              <div className="field-help">
                Adds center lines and reference marks for assembly
              </div>
            </div>

            <div className="checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={options.includeLabels}
                  onChange={(e) => onOptionsChange({ includeLabels: e.target.checked })}
                />
                Include part labels
              </label>
              <div className="field-help">
                Labels each part with its name and dimensions
              </div>
            </div>

            {(options.format.type === 'pdf') && (
              <div className="checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    checked={options.includeDimensions}
                    onChange={(e) => onOptionsChange({ includeDimensions: e.target.checked })}
                  />
                  Include dimensions
                </label>
                <div className="field-help">
                  Adds dimension lines and measurements to PDF output
                </div>
              </div>
            )}

            <div className="checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={options.optimizeForSpeed}
                  onChange={(e) => onOptionsChange({ optimizeForSpeed: e.target.checked })}
                />
                Optimize for cutting speed
              </label>
              <div className="field-help">
                Optimizes path order and settings for faster cutting
              </div>
            </div>
          </div>
        </section>

        {/* Sheet Size (Optional) */}
        <section className="settings-section">
          <h5>Material Sheet Size (Optional)</h5>
          <p className="section-description">
            Define your material sheet size for nesting optimization and utilization calculation.
          </p>

          <div className="field-row">
            <div className="field-group">
              <label htmlFor="sheet-width">Sheet Width</label>
              <NumberInput
                id="sheet-width"
                value={options.sheetSize?.width || 0}
                onChange={(value) => onOptionsChange({
                  sheetSize: value > 0 ? {
                    width: value,
                    height: options.sheetSize?.height || 300
                  } : undefined
                })}
                min={0}
                max={2000}
                step={1}
                unit="mm"
                placeholder="Leave empty for unlimited"
              />
            </div>

            <div className="field-group">
              <label htmlFor="sheet-height">Sheet Height</label>
              <NumberInput
                id="sheet-height"
                value={options.sheetSize?.height || 0}
                onChange={(value) => onOptionsChange({
                  sheetSize: value > 0 ? {
                    width: options.sheetSize?.width || 400,
                    height: value
                  } : undefined
                })}
                min={0}
                max={2000}
                step={1}
                unit="mm"
                placeholder="Leave empty for unlimited"
              />
            </div>
          </div>

          {options.sheetSize && (
            <div className="field-help">
              <div className="sheet-info">
                Sheet size: {options.sheetSize.width} × {options.sheetSize.height} mm
                ({(options.sheetSize.width * options.sheetSize.height / 1000000).toFixed(2)} m²)
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};