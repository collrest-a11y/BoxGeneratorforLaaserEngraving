/**
 * Tests for KerfTestInterface component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import KerfTestInterface from '../KerfTestInterface';
import { MATERIAL_PRESETS } from '@/utils/materialPresets';
import { KerfTestGenerator } from '@/utils/kerfTestGenerator';

// Mock the kerf test generator
jest.mock('@/utils/kerfTestGenerator', () => ({
  KerfTestGenerator: jest.fn().mockImplementation(() => ({
    getDefaultTestConfig: jest.fn().mockReturnValue({
      materialPreset: MATERIAL_PRESETS[0],
      sheetSize: { width: 200, height: 150 },
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      patterns: [
        {
          type: 'slot',
          nominal: 3.0,
          testRange: { min: 0.05, max: 0.15, step: 0.02 },
          quantity: 5,
          spacing: 10,
        },
      ],
      includeRuler: true,
      includeInstructions: true,
      testPurpose: 'calibration',
    }),
    generateKerfTest: jest.fn().mockReturnValue({
      success: true,
      data: {
        id: 'test-geometry',
        faces: [
          { id: 'face1', width: 10, height: 10, holes: [], cutLines: [], scoreLines: [], engraveLines: [] },
        ],
        estimatedCutTime: 5,
      },
    }),
    analyzeTestResults: jest.fn().mockReturnValue({
      testId: 'test-123',
      materialId: 'plywood-3mm',
      testDate: new Date(),
      measurements: [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.08, actualMeasurement: 3.02, deviation: 0.02 },
      ],
      optimizedKerf: 0.16,
      confidenceLevel: 0.85,
      recommendations: ['Test results show good consistency.'],
    }),
  })),
}));

// Mock the export engine
jest.mock('@/utils/exportEngine', () => ({
  ExportEngine: jest.fn().mockImplementation(() => ({
    exportGeometry: jest.fn().mockResolvedValue({
      success: true,
      data: '<svg>test</svg>',
      format: { extension: 'svg', mimeType: 'image/svg+xml' },
      metadata: {},
      warnings: [],
    }),
  })),
  EXPORT_FORMATS: {
    svg: { type: 'svg', extension: 'svg', mimeType: 'image/svg+xml' },
    dxf: { type: 'dxf', extension: 'dxf', mimeType: 'application/dxf' },
    pdf: { type: 'pdf', extension: 'pdf', mimeType: 'application/pdf' },
  },
}));

// Mock MaterialPresetManager
jest.mock('@/utils/materialPresets', () => ({
  ...jest.requireActual('@/utils/materialPresets'),
  MaterialPresetManager: jest.fn().mockImplementation(() => ({
    getOptimizedExportSettings: jest.fn().mockReturnValue({
      data: { layers: [] },
    }),
  })),
}));

// Mock URL.createObjectURL for file downloads
global.URL.createObjectURL = jest.fn().mockReturnValue('mock-url');
global.URL.revokeObjectURL = jest.fn();

describe('KerfTestInterface', () => {
  const selectedMaterial = MATERIAL_PRESETS[0];
  const mockOnTestGenerated = jest.fn();
  const mockOnResultsAnalyzed = jest.fn();

  beforeEach(() => {
    mockOnTestGenerated.mockClear();
    mockOnResultsAnalyzed.mockClear();
  });

  test('renders without material selected', () => {
    render(
      <KerfTestInterface
        onTestGenerated={mockOnTestGenerated}
        onResultsAnalyzed={mockOnResultsAnalyzed}
      />
    );

    expect(screen.getByText('No Material Selected')).toBeInTheDocument();
    expect(screen.getByText('Please select a material to generate kerf tests')).toBeInTheDocument();
  });

  test('renders with material selected', () => {
    render(
      <KerfTestInterface
        selectedMaterial={selectedMaterial}
        onTestGenerated={mockOnTestGenerated}
        onResultsAnalyzed={mockOnResultsAnalyzed}
      />
    );

    expect(screen.getByText('Kerf Test Generator')).toBeInTheDocument();
    expect(screen.getByText(`Generate calibration tests for ${selectedMaterial.name}`)).toBeInTheDocument();
  });

  test('shows both generate and analyze tabs', () => {
    render(
      <KerfTestInterface
        selectedMaterial={selectedMaterial}
        onTestGenerated={mockOnTestGenerated}
        onResultsAnalyzed={mockOnResultsAnalyzed}
      />
    );

    expect(screen.getByText('Generate Test')).toBeInTheDocument();
    expect(screen.getByText('Analyze Results')).toBeInTheDocument();
  });

  test('defaults to generate tab', () => {
    render(
      <KerfTestInterface
        selectedMaterial={selectedMaterial}
        onTestGenerated={mockOnTestGenerated}
        onResultsAnalyzed={mockOnResultsAnalyzed}
      />
    );

    const generateTab = screen.getByText('Generate Test');
    expect(generateTab).toHaveClass('border-blue-500', 'text-blue-600');
  });

  test('switches between tabs', async () => {
    const user = userEvent.setup();

    render(
      <KerfTestInterface
        selectedMaterial={selectedMaterial}
        onTestGenerated={mockOnTestGenerated}
        onResultsAnalyzed={mockOnResultsAnalyzed}
      />
    );

    const analyzeTab = screen.getByText('Analyze Results');
    await user.click(analyzeTab);

    expect(analyzeTab).toHaveClass('border-blue-500', 'text-blue-600');
    expect(screen.getByText('Test Results Analysis')).toBeInTheDocument();
  });

  describe('Generate Test Tab', () => {
    test('shows test sheet configuration', () => {
      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      expect(screen.getByText('Test Sheet Configuration')).toBeInTheDocument();
      expect(screen.getByLabelText('Sheet Width (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Sheet Height (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Include ruler')).toBeInTheDocument();
      expect(screen.getByLabelText('Include instructions')).toBeInTheDocument();
    });

    test('allows modifying sheet configuration', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const widthInput = screen.getByLabelText('Sheet Width (mm)');
      await user.clear(widthInput);
      await user.type(widthInput, '250');

      expect(widthInput).toHaveValue(250);
    });

    test('shows test patterns section', () => {
      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      expect(screen.getByText(/Test Patterns \(/)).toBeInTheDocument();
      expect(screen.getByText('Add Pattern')).toBeInTheDocument();
    });

    test('allows adding test patterns', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const addButton = screen.getByText('Add Pattern');
      await user.click(addButton);

      // Should show more patterns after adding
      expect(screen.getAllByText('Remove')).toHaveLength(2); // One default + one added
    });

    test('allows removing test patterns', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const removeButton = screen.getByText('Remove');
      await user.click(removeButton);

      expect(screen.getByText('No test patterns configured')).toBeInTheDocument();
    });

    test('shows generate button when patterns exist', () => {
      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      expect(screen.getByText('Generate Test Sheet')).toBeInTheDocument();
    });

    test('generates test when button clicked', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const generateButton = screen.getByText('Generate Test Sheet');
      await user.click(generateButton);

      await waitFor(() => {
        expect(mockOnTestGenerated).toHaveBeenCalled();
      });
    });

    test('shows export options after test generation', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const generateButton = screen.getByText('Generate Test Sheet');
      await user.click(generateButton);

      await waitFor(() => {
        expect(screen.getByText('Test Generated Successfully!')).toBeInTheDocument();
        expect(screen.getByText('Export SVG')).toBeInTheDocument();
        expect(screen.getByText('Export DXF')).toBeInTheDocument();
        expect(screen.getByText('Export PDF')).toBeInTheDocument();
      });
    });

    test('handles export button clicks', async () => {
      const user = userEvent.setup();

      // Mock document methods for file download
      const createElementSpy = jest.spyOn(document, 'createElement');
      const appendChildSpy = jest.spyOn(document.body, 'appendChild');
      const removeChildSpy = jest.spyOn(document.body, 'removeChild');

      const mockAnchor = {
        href: '',
        download: '',
        click: jest.fn(),
      } as any;

      createElementSpy.mockReturnValue(mockAnchor);
      appendChildSpy.mockImplementation(() => {});
      removeChildSpy.mockImplementation(() => {});

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Generate test first
      const generateButton = screen.getByText('Generate Test Sheet');
      await user.click(generateButton);

      await waitFor(() => {
        expect(screen.getByText('Export SVG')).toBeInTheDocument();
      });

      // Click export
      const exportButton = screen.getByText('Export SVG');
      await user.click(exportButton);

      await waitFor(() => {
        expect(mockAnchor.click).toHaveBeenCalled();
      });

      createElementSpy.mockRestore();
      appendChildSpy.mockRestore();
      removeChildSpy.mockRestore();
    });
  });

  describe('Test Pattern Configuration', () => {
    test('shows pattern configuration fields', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Should show default slot test configuration
      expect(screen.getByText('Slot Test')).toBeInTheDocument();
      expect(screen.getByLabelText('Nominal Size (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Quantity')).toBeInTheDocument();
      expect(screen.getByLabelText('Min Kerf (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Max Kerf (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Step Size (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Spacing (mm)')).toBeInTheDocument();
    });

    test('allows modifying pattern configuration', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const nominalInput = screen.getByLabelText('Nominal Size (mm)');
      await user.clear(nominalInput);
      await user.type(nominalInput, '5.0');

      expect(nominalInput).toHaveValue(5);
    });

    test('shows test variation count', () => {
      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Should calculate and show number of test variations
      expect(screen.getByText(/Will generate \d+ test variations/)).toBeInTheDocument();
    });
  });

  describe('Analyze Results Tab', () => {
    beforeEach(async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const analyzeTab = screen.getByText('Analyze Results');
      await user.click(analyzeTab);
    });

    test('shows test results analysis interface', () => {
      expect(screen.getByText('Test Results Analysis')).toBeInTheDocument();
      expect(screen.getByText('Enter your actual measurements to calculate optimal kerf compensation')).toBeInTheDocument();
    });

    test('shows measurement input form', () => {
      expect(screen.getByText('Add Measurement')).toBeInTheDocument();
      expect(screen.getByLabelText('Pattern Type')).toBeInTheDocument();
      expect(screen.getByLabelText('Nominal (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Kerf Compensation (mm)')).toBeInTheDocument();
      expect(screen.getByLabelText('Actual Measurement (mm)')).toBeInTheDocument();
    });

    test('allows adding measurements', async () => {
      const user = userEvent.setup();

      const addButton = screen.getByText('Add');
      await user.click(addButton);

      expect(screen.getByText(/Recorded Measurements \(1\)/)).toBeInTheDocument();
    });

    test('shows measurements table after adding measurements', async () => {
      const user = userEvent.setup();

      const addButton = screen.getByText('Add');
      await user.click(addButton);

      expect(screen.getByText('Pattern')).toBeInTheDocument();
      expect(screen.getByText('Nominal')).toBeInTheDocument();
      expect(screen.getByText('Kerf Comp.')).toBeInTheDocument();
      expect(screen.getByText('Actual')).toBeInTheDocument();
      expect(screen.getByText('Deviation')).toBeInTheDocument();
    });

    test('allows removing measurements', async () => {
      const user = userEvent.setup();

      // Add a measurement
      const addButton = screen.getByText('Add');
      await user.click(addButton);

      // Remove it
      const removeButton = screen.getByText('Remove');
      await user.click(removeButton);

      expect(screen.queryByText(/Recorded Measurements/)).not.toBeInTheDocument();
    });

    test('shows analyze button when measurements exist', async () => {
      const user = userEvent.setup();

      const addButton = screen.getByText('Add');
      await user.click(addButton);

      expect(screen.getByText('Analyze Results & Calculate Optimal Kerf')).toBeInTheDocument();
    });

    test('analyzes measurements when button clicked', async () => {
      const user = userEvent.setup();

      // Add a measurement
      const addButton = screen.getByText('Add');
      await user.click(addButton);

      // Analyze
      const analyzeButton = screen.getByText('Analyze Results & Calculate Optimal Kerf');
      await user.click(analyzeButton);

      expect(mockOnResultsAnalyzed).toHaveBeenCalled();
    });

    test('calculates and shows deviation colors', async () => {
      const user = userEvent.setup();

      // Mock good measurement (low deviation)
      const nominalInput = screen.getByLabelText('Nominal (mm)');
      const actualInput = screen.getByLabelText('Actual Measurement (mm)');

      await user.clear(nominalInput);
      await user.type(nominalInput, '3.0');
      await user.clear(actualInput);
      await user.type(actualInput, '3.02'); // Small deviation

      const addButton = screen.getByText('Add');
      await user.click(addButton);

      // Should show green color for good deviation
      const deviationCell = screen.getByText('0.020mm');
      expect(deviationCell).toHaveClass('text-green-600');
    });

    test('allows modifying measurement inputs', async () => {
      const user = userEvent.setup();

      const patternSelect = screen.getByLabelText('Pattern Type');
      await user.selectOptions(patternSelect, 'circle');

      expect(patternSelect).toHaveValue('circle');
    });
  });

  describe('Integration', () => {
    test('initializes with default test config when material changes', () => {
      const { rerender } = render(
        <KerfTestInterface
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Initially no material
      expect(screen.getByText('No Material Selected')).toBeInTheDocument();

      // Add material
      rerender(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Should now show test configuration
      expect(screen.getByText('Test Sheet Configuration')).toBeInTheDocument();
    });

    test('preserves tab state when switching materials', async () => {
      const user = userEvent.setup();

      const { rerender } = render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Switch to analyze tab
      const analyzeTab = screen.getByText('Analyze Results');
      await user.click(analyzeTab);

      // Change material
      rerender(
        <KerfTestInterface
          selectedMaterial={MATERIAL_PRESETS[1]}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      // Should still be on analyze tab
      expect(analyzeTab).toHaveClass('border-blue-500', 'text-blue-600');
    });
  });

  describe('Error Handling', () => {
    test('handles test generation errors gracefully', async () => {
      const user = userEvent.setup();

      // Mock failed generation
      (KerfTestGenerator as jest.Mock).mockImplementation(() => ({
        getDefaultTestConfig: jest.fn().mockReturnValue({
          patterns: [{ type: 'slot', nominal: 3 }],
        }),
        generateKerfTest: jest.fn().mockReturnValue({
          success: false,
          error: { message: 'Generation failed' },
        }),
      }));

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const generateButton = screen.getByText('Generate Test Sheet');
      await user.click(generateButton);

      // Should not show success message
      expect(screen.queryByText('Test Generated Successfully!')).not.toBeInTheDocument();
    });

    test('handles empty measurements analysis', async () => {
      const user = userEvent.setup();

      render(
        <KerfTestInterface
          selectedMaterial={selectedMaterial}
          onTestGenerated={mockOnTestGenerated}
          onResultsAnalyzed={mockOnResultsAnalyzed}
        />
      );

      const analyzeTab = screen.getByText('Analyze Results');
      await user.click(analyzeTab);

      // Try to analyze without measurements
      expect(screen.queryByText('Analyze Results & Calculate Optimal Kerf')).not.toBeInTheDocument();
    });
  });
});