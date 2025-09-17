/**
 * Kerf test generation and analysis interface
 * Provides tools for material calibration and kerf optimization
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  KerfTestGenerator,
  type KerfTestConfig,
  type TestPatternConfig,
  type KerfTestResult,
} from '@/utils/kerfTestGenerator';
import { MaterialPresetManager, type MaterialPreset } from '@/utils/materialPresets';
import { ExportEngine, type ExportOptions, EXPORT_FORMATS } from '@/utils/exportEngine';

interface KerfTestInterfaceProps {
  selectedMaterial?: MaterialPreset;
  onTestGenerated?: (testGeometry: any) => void;
  onResultsAnalyzed?: (results: KerfTestResult) => void;
}

interface TestPatternConfigProps {
  config: TestPatternConfig;
  onChange: (config: TestPatternConfig) => void;
  onRemove: () => void;
  material: MaterialPreset;
}

const TestPatternConfigComponent: React.FC<TestPatternConfigProps> = ({
  config,
  onChange,
  onRemove,
  material,
}) => {
  const patternTypeNames = {
    'slot': 'Slot Test',
    'circle': 'Circle Test',
    'rectangle': 'Rectangle Test',
    'tab': 'Tab Test',
    'corner': 'Corner Test',
    'finger-joint': 'Finger Joint Test',
  };

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-medium text-gray-900">
          {patternTypeNames[config.type]}
        </h4>
        <button
          onClick={onRemove}
          className="text-red-600 hover:text-red-800 text-sm"
        >
          Remove
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Nominal Size (mm)
          </label>
          <input
            type="number"
            value={config.nominal}
            onChange={(e) => onChange({ ...config, nominal: parseFloat(e.target.value) || 0 })}
            min="0.1"
            step="0.1"
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Quantity
          </label>
          <input
            type="number"
            value={config.quantity}
            onChange={(e) => onChange({ ...config, quantity: parseInt(e.target.value) || 1 })}
            min="1"
            max="10"
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Min Kerf (mm)
          </label>
          <input
            type="number"
            value={config.testRange.min}
            onChange={(e) => onChange({
              ...config,
              testRange: { ...config.testRange, min: parseFloat(e.target.value) || 0 }
            })}
            min="0"
            step="0.01"
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Max Kerf (mm)
          </label>
          <input
            type="number"
            value={config.testRange.max}
            onChange={(e) => onChange({
              ...config,
              testRange: { ...config.testRange, max: parseFloat(e.target.value) || 0 }
            })}
            min={config.testRange.min}
            step="0.01"
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Step Size (mm)
          </label>
          <input
            type="number"
            value={config.testRange.step}
            onChange={(e) => onChange({
              ...config,
              testRange: { ...config.testRange, step: parseFloat(e.target.value) || 0.01 }
            })}
            min="0.01"
            max={config.testRange.max - config.testRange.min}
            step="0.01"
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Spacing (mm)
          </label>
          <input
            type="number"
            value={config.spacing}
            onChange={(e) => onChange({ ...config, spacing: parseFloat(e.target.value) || 5 })}
            min="1"
            step="1"
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="mt-2 text-xs text-gray-600">
        Will generate {Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1} test variations
      </div>
    </div>
  );
};

interface TestResultsAnalyzerProps {
  material: MaterialPreset;
  onResultsSubmit: (results: KerfTestResult) => void;
}

const TestResultsAnalyzer: React.FC<TestResultsAnalyzerProps> = ({
  material,
  onResultsSubmit,
}) => {
  const [measurements, setMeasurements] = useState<Array<{
    patternType: string;
    nominal: number;
    kerfCompensation: number;
    actualMeasurement: number;
  }>>([]);

  const [newMeasurement, setNewMeasurement] = useState({
    patternType: 'slot',
    nominal: material.thickness,
    kerfCompensation: material.kerf / 2,
    actualMeasurement: material.thickness,
  });

  const generator = useMemo(() => new KerfTestGenerator(), []);

  const addMeasurement = () => {
    setMeasurements([...measurements, { ...newMeasurement }]);
    setNewMeasurement({
      ...newMeasurement,
      actualMeasurement: newMeasurement.nominal,
    });
  };

  const removeMeasurement = (index: number) => {
    setMeasurements(measurements.filter((_, i) => i !== index));
  };

  const analyzeMeasurements = () => {
    if (measurements.length === 0) return;

    const results = generator.analyzeTestResults(measurements);
    onResultsSubmit(results);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Test Results Analysis
        </h3>
        <p className="text-sm text-gray-600">
          Enter your actual measurements to calculate optimal kerf compensation
        </p>
      </div>

      {/* Add New Measurement */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="text-sm font-medium text-blue-900 mb-3">
          Add Measurement
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Pattern Type
            </label>
            <select
              value={newMeasurement.patternType}
              onChange={(e) => setNewMeasurement({
                ...newMeasurement,
                patternType: e.target.value
              })}
              className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="slot">Slot</option>
              <option value="circle">Circle</option>
              <option value="rectangle">Rectangle</option>
              <option value="tab">Tab</option>
              <option value="corner">Corner</option>
              <option value="finger-joint">Finger Joint</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Nominal (mm)
            </label>
            <input
              type="number"
              value={newMeasurement.nominal}
              onChange={(e) => setNewMeasurement({
                ...newMeasurement,
                nominal: parseFloat(e.target.value) || 0
              })}
              step="0.1"
              className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Kerf Compensation (mm)
            </label>
            <input
              type="number"
              value={newMeasurement.kerfCompensation}
              onChange={(e) => setNewMeasurement({
                ...newMeasurement,
                kerfCompensation: parseFloat(e.target.value) || 0
              })}
              step="0.01"
              className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Actual Measurement (mm)
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                value={newMeasurement.actualMeasurement}
                onChange={(e) => setNewMeasurement({
                  ...newMeasurement,
                  actualMeasurement: parseFloat(e.target.value) || 0
                })}
                step="0.01"
                className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                onClick={addMeasurement}
                className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Measurements Table */}
      {measurements.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 border-b">
            <h4 className="text-sm font-medium text-gray-900">
              Recorded Measurements ({measurements.length})
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left">Pattern</th>
                  <th className="px-4 py-2 text-right">Nominal</th>
                  <th className="px-4 py-2 text-right">Kerf Comp.</th>
                  <th className="px-4 py-2 text-right">Actual</th>
                  <th className="px-4 py-2 text-right">Deviation</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((measurement, index) => {
                  const deviation = Math.abs(measurement.actualMeasurement - measurement.nominal);
                  return (
                    <tr key={index} className="border-t">
                      <td className="px-4 py-2">{measurement.patternType}</td>
                      <td className="px-4 py-2 text-right">{measurement.nominal.toFixed(2)}mm</td>
                      <td className="px-4 py-2 text-right">{measurement.kerfCompensation.toFixed(3)}mm</td>
                      <td className="px-4 py-2 text-right">{measurement.actualMeasurement.toFixed(2)}mm</td>
                      <td className={`px-4 py-2 text-right font-medium ${
                        deviation < 0.05 ? 'text-green-600' :
                        deviation < 0.1 ? 'text-yellow-600' :
                        'text-red-600'
                      }`}>
                        {deviation.toFixed(3)}mm
                      </td>
                      <td className="px-4 py-2">
                        <button
                          onClick={() => removeMeasurement(index)}
                          className="text-red-600 hover:text-red-800"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Analyze Button */}
      {measurements.length > 0 && (
        <button
          onClick={analyzeMeasurements}
          className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium"
        >
          Analyze Results & Calculate Optimal Kerf
        </button>
      )}
    </div>
  );
};

export const KerfTestInterface: React.FC<KerfTestInterfaceProps> = ({
  selectedMaterial,
  onTestGenerated,
  onResultsAnalyzed,
}) => {
  const [activeTab, setActiveTab] = useState<'generate' | 'analyze'>('generate');
  const [generator] = useState(() => new KerfTestGenerator());
  const [materialManager] = useState(() => new MaterialPresetManager());
  const [exportEngine] = useState(() => new ExportEngine());

  const [testConfig, setTestConfig] = useState<KerfTestConfig | null>(null);
  const [generatedTest, setGeneratedTest] = useState<any>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Initialize test config when material changes
  useEffect(() => {
    if (selectedMaterial) {
      try {
        const defaultConfig = generator.getDefaultTestConfig(selectedMaterial.id);
        setTestConfig(defaultConfig);
      } catch (error) {
        console.error('Failed to create default test config:', error);
      }
    }
  }, [selectedMaterial, generator]);

  const generateTest = async () => {
    if (!testConfig) return;

    setIsGenerating(true);
    try {
      const result = generator.generateKerfTest(testConfig);
      if (result.success) {
        setGeneratedTest(result.data);
        onTestGenerated?.(result.data);
      } else {
        console.error('Test generation failed:', result.error);
      }
    } catch (error) {
      console.error('Test generation error:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const exportTest = async (format: 'svg' | 'dxf' | 'pdf') => {
    if (!generatedTest || !selectedMaterial) return;

    try {
      const exportOptions: ExportOptions = {
        format: EXPORT_FORMATS[format],
        spacing: 5,
        margins: { top: 10, right: 10, bottom: 10, left: 10 },
        orientation: 'landscape',
        applyKerf: false, // Kerf test should be cut without additional compensation
        kerfMethod: 'none',
        separateLayers: true,
        layers: materialManager.getOptimizedExportSettings(selectedMaterial.id).data?.layers || [],
        precision: 3,
        units: 'mm',
        includeGuides: false,
        includeDimensions: false,
        includeLabels: true,
        optimizeForSpeed: false,
      };

      const result = await exportEngine.exportGeometry(generatedTest, exportOptions);
      if (result.success && result.data) {
        // Create download
        const blob = new Blob([result.data], { type: result.format.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `kerf-test-${selectedMaterial.id}.${result.format.extension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  const addTestPattern = () => {
    if (!testConfig) return;

    const newPattern: TestPatternConfig = {
      type: 'slot',
      nominal: selectedMaterial?.thickness || 3,
      testRange: { min: 0.05, max: 0.15, step: 0.02 },
      quantity: 5,
      spacing: 10,
    };

    setTestConfig({
      ...testConfig,
      patterns: [...testConfig.patterns, newPattern],
    });
  };

  const updateTestPattern = (index: number, pattern: TestPatternConfig) => {
    if (!testConfig) return;

    const newPatterns = [...testConfig.patterns];
    newPatterns[index] = pattern;
    setTestConfig({
      ...testConfig,
      patterns: newPatterns,
    });
  };

  const removeTestPattern = (index: number) => {
    if (!testConfig) return;

    setTestConfig({
      ...testConfig,
      patterns: testConfig.patterns.filter((_, i) => i !== index),
    });
  };

  if (!selectedMaterial) {
    return (
      <div className="text-center py-8 text-gray-500">
        <div className="text-lg mb-2">No Material Selected</div>
        <div className="text-sm">
          Please select a material to generate kerf tests
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900">
          Kerf Test Generator
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          Generate calibration tests for {selectedMaterial.name}
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('generate')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'generate'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Generate Test
          </button>
          <button
            onClick={() => setActiveTab('analyze')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'analyze'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Analyze Results
          </button>
        </nav>
      </div>

      {/* Generate Tab */}
      {activeTab === 'generate' && testConfig && (
        <div className="space-y-6">
          {/* Sheet Configuration */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              Test Sheet Configuration
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sheet Width (mm)
                </label>
                <input
                  type="number"
                  value={testConfig.sheetSize.width}
                  onChange={(e) => setTestConfig({
                    ...testConfig,
                    sheetSize: {
                      ...testConfig.sheetSize,
                      width: parseFloat(e.target.value) || 200
                    }
                  })}
                  min="50"
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sheet Height (mm)
                </label>
                <input
                  type="number"
                  value={testConfig.sheetSize.height}
                  onChange={(e) => setTestConfig({
                    ...testConfig,
                    sheetSize: {
                      ...testConfig.sheetSize,
                      height: parseFloat(e.target.value) || 150
                    }
                  })}
                  min="50"
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="include-ruler"
                  checked={testConfig.includeRuler}
                  onChange={(e) => setTestConfig({
                    ...testConfig,
                    includeRuler: e.target.checked
                  })}
                  className="mr-2"
                />
                <label htmlFor="include-ruler" className="text-sm text-gray-700">
                  Include ruler
                </label>
              </div>
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="include-instructions"
                  checked={testConfig.includeInstructions}
                  onChange={(e) => setTestConfig({
                    ...testConfig,
                    includeInstructions: e.target.checked
                  })}
                  className="mr-2"
                />
                <label htmlFor="include-instructions" className="text-sm text-gray-700">
                  Include instructions
                </label>
              </div>
            </div>
          </div>

          {/* Test Patterns */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium text-gray-900">
                Test Patterns ({testConfig.patterns.length})
              </h3>
              <button
                onClick={addTestPattern}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
              >
                Add Pattern
              </button>
            </div>

            {testConfig.patterns.map((pattern, index) => (
              <TestPatternConfigComponent
                key={index}
                config={pattern}
                onChange={(newPattern) => updateTestPattern(index, newPattern)}
                onRemove={() => removeTestPattern(index)}
                material={selectedMaterial}
              />
            ))}

            {testConfig.patterns.length === 0 && (
              <div className="text-center py-8 text-gray-500 border-2 border-dashed border-gray-300 rounded-lg">
                <div className="text-lg mb-2">No test patterns configured</div>
                <button
                  onClick={addTestPattern}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Add First Pattern
                </button>
              </div>
            )}
          </div>

          {/* Generate Button */}
          {testConfig.patterns.length > 0 && (
            <div className="flex gap-4">
              <button
                onClick={generateTest}
                disabled={isGenerating}
                className="flex-1 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50"
              >
                {isGenerating ? 'Generating...' : 'Generate Test Sheet'}
              </button>
            </div>
          )}

          {/* Generated Test Actions */}
          {generatedTest && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h4 className="text-sm font-medium text-green-900 mb-3">
                Test Generated Successfully!
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm text-green-800 mb-4">
                <div>Parts: {generatedTest.faces.length}</div>
                <div>Estimated time: {generatedTest.estimatedCutTime} min</div>
                <div>Material: {selectedMaterial.name}</div>
                <div>Thickness: {selectedMaterial.thickness}mm</div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => exportTest('svg')}
                  className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700"
                >
                  Export SVG
                </button>
                <button
                  onClick={() => exportTest('dxf')}
                  className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700"
                >
                  Export DXF
                </button>
                <button
                  onClick={() => exportTest('pdf')}
                  className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700"
                >
                  Export PDF
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Analyze Tab */}
      {activeTab === 'analyze' && (
        <TestResultsAnalyzer
          material={selectedMaterial}
          onResultsSubmit={(results) => {
            onResultsAnalyzed?.(results);
            console.log('Analysis results:', results);
          }}
        />
      )}
    </div>
  );
};

export default KerfTestInterface;