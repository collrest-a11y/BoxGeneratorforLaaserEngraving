/**
 * Main export panel component with format selection and options
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  selectCurrentGeometry,
  selectIsGenerating,
  setExportData,
  clearExportData,
} from '@/store/slices/geometrySlice';
import { ExportEngine, EXPORT_FORMATS, type ExportOptions, type ExportResult } from '@/utils/exportEngine';
import { MaterialPresetManager } from '@/utils/materialPresets';
import { LayerManager } from '@/utils/layerManager';
import { ExportValidator, type ValidationReport } from '@/utils/exportValidator';
import { ExportFormatSelector } from './ExportFormatSelector';
import { ExportSettings } from './ExportSettings';
import { LayerConfiguration } from './LayerConfiguration';
import { ExportValidation } from './ExportValidation';
import { ExportProgress } from './ExportProgress';
import { Button } from '@/components/ui/controls/Button';

interface ExportPanelProps {
  className?: string;
}

interface ExportState {
  isExporting: boolean;
  progress: number;
  result: ExportResult | null;
  error: string | null;
  validation: ValidationReport | null;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({ className = '' }) => {
  const dispatch = useDispatch();
  const geometry = useSelector(selectCurrentGeometry);
  const isGenerating = useSelector(selectIsGenerating);

  // Export state
  const [exportState, setExportState] = useState<ExportState>({
    isExporting: false,
    progress: 0,
    result: null,
    error: null,
    validation: null,
  });

  // Export configuration
  const [selectedFormat, setSelectedFormat] = useState<'svg' | 'dxf' | 'pdf'>('svg');
  const [exportOptions, setExportOptions] = useState<ExportOptions | null>(null);
  const [materialPresetId, setMaterialPresetId] = useState<string>('');
  const [softwareProfileId, setSoftwareProfileId] = useState<string>('');

  // Managers
  const exportEngine = useMemo(() => new ExportEngine(), []);
  const materialManager = useMemo(() => new MaterialPresetManager(), []);
  const layerManager = useMemo(() => new LayerManager(), []);
  const validator = useMemo(() => new ExportValidator(), []);

  // Initialize export options when format changes
  useEffect(() => {
    const defaultOptions = exportEngine.getDefaultOptions(selectedFormat);
    setExportOptions(defaultOptions);
  }, [selectedFormat, exportEngine]);

  // Validate configuration when options change
  useEffect(() => {
    if (!geometry || !exportOptions) {
      setExportState(prev => ({ ...prev, validation: null }));
      return;
    }

    const materialPreset = materialPresetId ? materialManager.getPreset(materialPresetId) : undefined;
    const softwareProfile = softwareProfileId ? layerManager.getSoftwareProfile(softwareProfileId) : undefined;

    const validation = validator.validateExport(
      geometry,
      exportOptions,
      materialPreset || undefined,
      softwareProfile || undefined
    );

    setExportState(prev => ({ ...prev, validation }));
  }, [geometry, exportOptions, materialPresetId, softwareProfileId, materialManager, layerManager, validator]);

  /**
   * Handle export format selection
   */
  const handleFormatChange = (format: 'svg' | 'dxf' | 'pdf') => {
    setSelectedFormat(format);
    setExportState(prev => ({ ...prev, result: null, error: null }));
  };

  /**
   * Handle export options update
   */
  const handleOptionsChange = (newOptions: Partial<ExportOptions>) => {
    if (!exportOptions) return;

    setExportOptions(prev => prev ? { ...prev, ...newOptions } : null);
  };

  /**
   * Handle material preset selection
   */
  const handleMaterialPresetChange = (presetId: string) => {
    setMaterialPresetId(presetId);

    if (presetId && exportOptions) {
      const optimizedSettings = materialManager.getOptimizedExportSettings(presetId, softwareProfileId);
      if (optimizedSettings.success) {
        setExportOptions(prev => prev ? { ...prev, ...optimizedSettings.data } : null);
      }
    }
  };

  /**
   * Handle software profile selection
   */
  const handleSoftwareProfileChange = (profileId: string) => {
    setSoftwareProfileId(profileId);

    if (profileId && exportOptions) {
      const profile = layerManager.getSoftwareProfile(profileId);
      if (profile) {
        // Optimize layers for selected software
        const optimizedLayers = layerManager.optimizeForSoftware(
          exportOptions.layers,
          profileId,
          materialPresetId ? materialManager.getPreset(materialPresetId) || undefined : undefined
        );

        setExportOptions(prev => prev ? {
          ...prev,
          layers: optimizedLayers,
          format: {
            ...prev.format,
            type: profile.preferredFormat,
            name: EXPORT_FORMATS[profile.preferredFormat].name,
            extension: EXPORT_FORMATS[profile.preferredFormat].extension,
            mimeType: EXPORT_FORMATS[profile.preferredFormat].mimeType,
            supportsLayers: EXPORT_FORMATS[profile.preferredFormat].supportsLayers,
            supportsKerf: EXPORT_FORMATS[profile.preferredFormat].supportsKerf,
          },
        } : null);

        // Update selected format if different
        if (profile.preferredFormat !== selectedFormat) {
          setSelectedFormat(profile.preferredFormat);
        }
      }
    }
  };

  /**
   * Execute export
   */
  const handleExport = async () => {
    if (!geometry || !exportOptions) return;

    setExportState(prev => ({
      ...prev,
      isExporting: true,
      progress: 0,
      result: null,
      error: null,
    }));

    try {
      // Simulate progress updates
      const progressInterval = setInterval(() => {
        setExportState(prev => ({
          ...prev,
          progress: Math.min(prev.progress + 10, 90),
        }));
      }, 100);

      const result = await exportEngine.exportGeometry(geometry, exportOptions);

      clearInterval(progressInterval);

      if (result.success) {
        setExportState(prev => ({
          ...prev,
          isExporting: false,
          progress: 100,
          result,
          error: null,
        }));

        // Store in Redux for download
        dispatch(setExportData({
          format: exportOptions.format.type,
          data: typeof result.data === 'string' ? result.data : btoa(String.fromCharCode(...result.data!)),
        }));
      } else {
        setExportState(prev => ({
          ...prev,
          isExporting: false,
          progress: 0,
          result: null,
          error: result.error || 'Export failed',
        }));
      }
    } catch (error) {
      setExportState(prev => ({
        ...prev,
        isExporting: false,
        progress: 0,
        result: null,
        error: `Export failed: ${error}`,
      }));
    }
  };

  /**
   * Download exported file
   */
  const handleDownload = () => {
    if (!exportState.result?.data || !exportOptions) return;

    const blob = typeof exportState.result.data === 'string'
      ? new Blob([exportState.result.data], { type: exportOptions.format.mimeType })
      : new Blob([exportState.result.data], { type: exportOptions.format.mimeType });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `box-export.${exportOptions.format.extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  /**
   * Clear export results
   */
  const handleClear = () => {
    setExportState({
      isExporting: false,
      progress: 0,
      result: null,
      error: null,
      validation: exportState.validation,
    });
    dispatch(clearExportData());
  };

  // Check if export is ready
  const canExport = geometry &&
                  exportOptions &&
                  !isGenerating &&
                  !exportState.isExporting &&
                  exportState.validation?.overall !== 'fail';

  const hasWarnings = exportState.validation?.overall === 'warning';
  const hasCriticalIssues = exportState.validation?.summary.criticalIssues > 0;

  return (
    <div className={`export-panel ${className}`}>
      <div className="export-panel__header">
        <h3>Export Options</h3>
        {!geometry && (
          <p className="export-panel__no-geometry">
            Generate box geometry first to enable export options.
          </p>
        )}
      </div>

      {geometry && (
        <div className="export-panel__content">
          {/* Format Selection */}
          <section className="export-panel__section">
            <ExportFormatSelector
              selectedFormat={selectedFormat}
              onFormatChange={handleFormatChange}
              softwareProfileId={softwareProfileId}
              onSoftwareProfileChange={handleSoftwareProfileChange}
            />
          </section>

          {/* Export Settings */}
          {exportOptions && (
            <section className="export-panel__section">
              <ExportSettings
                options={exportOptions}
                onOptionsChange={handleOptionsChange}
                materialPresetId={materialPresetId}
                onMaterialPresetChange={handleMaterialPresetChange}
              />
            </section>
          )}

          {/* Layer Configuration */}
          {exportOptions?.separateLayers && (
            <section className="export-panel__section">
              <LayerConfiguration
                layers={exportOptions.layers}
                onLayersChange={(layers) => handleOptionsChange({ layers })}
                softwareProfileId={softwareProfileId}
              />
            </section>
          )}

          {/* Validation Results */}
          {exportState.validation && (
            <section className="export-panel__section">
              <ExportValidation
                validation={exportState.validation}
                geometry={geometry}
                options={exportOptions}
              />
            </section>
          )}

          {/* Export Progress */}
          {exportState.isExporting && (
            <section className="export-panel__section">
              <ExportProgress
                progress={exportState.progress}
                stage="Generating export file..."
              />
            </section>
          )}

          {/* Export Results */}
          {exportState.result && (
            <section className="export-panel__section">
              <div className="export-results">
                <div className="export-results__summary">
                  <h4>Export Complete</h4>
                  <div className="export-results__metadata">
                    <div>Format: {exportState.result.format.name}</div>
                    <div>File Size: {(exportState.result.metadata.fileSize / 1024).toFixed(1)} KB</div>
                    <div>Parts: {exportState.result.metadata.partCount}</div>
                    <div>Est. Cut Time: {exportState.result.metadata.estimatedCutTime.toFixed(1)} min</div>
                  </div>
                </div>

                <div className="export-results__actions">
                  <Button
                    onClick={handleDownload}
                    variant="primary"
                    size="medium"
                  >
                    Download File
                  </Button>
                  <Button
                    onClick={handleClear}
                    variant="secondary"
                    size="medium"
                  >
                    Clear
                  </Button>
                </div>

                {exportState.result.warnings.length > 0 && (
                  <div className="export-results__warnings">
                    <h5>Warnings:</h5>
                    <ul>
                      {exportState.result.warnings.map((warning, index) => (
                        <li key={index}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Export Error */}
          {exportState.error && (
            <section className="export-panel__section">
              <div className="export-error">
                <h4>Export Failed</h4>
                <p>{exportState.error}</p>
                <Button
                  onClick={handleClear}
                  variant="secondary"
                  size="small"
                >
                  Clear Error
                </Button>
              </div>
            </section>
          )}

          {/* Export Actions */}
          <section className="export-panel__actions">
            <Button
              onClick={handleExport}
              disabled={!canExport}
              variant={hasCriticalIssues ? 'danger' : hasWarnings ? 'warning' : 'primary'}
              size="large"
              fullWidth
            >
              {hasCriticalIssues ? 'Cannot Export (Critical Issues)' :
               hasWarnings ? 'Export with Warnings' : 'Export'}
            </Button>

            {exportState.validation && (
              <div className="export-panel__validation-summary">
                <div className={`validation-status validation-status--${exportState.validation.overall}`}>
                  Status: {exportState.validation.overall.toUpperCase()}
                </div>
                {exportState.validation.summary.totalIssues > 0 && (
                  <div className="validation-issues">
                    {exportState.validation.summary.totalIssues} issues found
                    {exportState.validation.summary.criticalIssues > 0 && (
                      <span className="critical-count">
                        ({exportState.validation.summary.criticalIssues} critical)
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default ExportPanel;