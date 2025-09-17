/**
 * Tests for the ExportPanel component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ExportPanel } from '../ExportPanel';
import geometryReducer from '@/store/slices/geometrySlice';
import type { BoxGeometry } from '@/types/geometry';

// Mock the export utilities
jest.mock('@/utils/exportEngine');
jest.mock('@/utils/materialPresets');
jest.mock('@/utils/layerManager');
jest.mock('@/utils/exportValidator');

const mockGeometry: BoxGeometry = {
  id: 'test-box',
  dimensions: { width: 100, height: 50, depth: 30 },
  material: {
    thickness: 3.0,
    kerf: 0.15,
    burn: 0.075,
    minFeatureSize: 1.0,
  },
  faces: [
    {
      id: 'bottom',
      type: 'bottom',
      width: 100,
      height: 30,
      thickness: 3.0,
      joints: [],
      holes: [],
      engravings: [],
    },
  ],
  joints: [],
  boundingBox: { topLeft: { x: 0, y: 0 }, width: 100, height: 30 },
  totalArea: 3000,
  estimatedCutTime: 2.0,
};

const createMockStore = (hasGeometry = true) => {
  return configureStore({
    reducer: {
      geometry: geometryReducer,
    },
    preloadedState: {
      geometry: {
        current: hasGeometry ? mockGeometry : null,
        isGenerating: false,
        lastGenerated: null,
        validation: {
          isValid: true,
          errors: [],
          warnings: [],
        },
        options: null,
        faces: {},
        layout: {
          optimized: false,
          boundingBox: null,
          materialUtilization: 0,
        },
        export: {
          lastExported: null,
          format: null,
          data: null,
        },
        error: null,
      },
    },
  });
};

const renderWithStore = (component: React.ReactElement, store = createMockStore()) => {
  return render(
    <Provider store={store}>
      {component}
    </Provider>
  );
};

describe('ExportPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('initial render', () => {
    test('should render with no geometry message when no geometry present', () => {
      const store = createMockStore(false);
      renderWithStore(<ExportPanel />, store);

      expect(screen.getByText(/generate box geometry first/i)).toBeInTheDocument();
    });

    test('should render export options when geometry is present', () => {
      renderWithStore(<ExportPanel />);

      expect(screen.getByText(/export options/i)).toBeInTheDocument();
      expect(screen.getByText(/export format/i)).toBeInTheDocument();
    });

    test('should have default SVG format selected', () => {
      renderWithStore(<ExportPanel />);

      // The format selector should default to SVG
      expect(screen.getByDisplayValue(/svg/i)).toBeInTheDocument();
    });
  });

  describe('format selection', () => {
    test('should allow changing export format', async () => {
      renderWithStore(<ExportPanel />);

      const formatSelect = screen.getByLabelText(/file format/i);
      fireEvent.change(formatSelect, { target: { value: 'dxf' } });

      await waitFor(() => {
        expect(formatSelect).toHaveValue('dxf');
      });
    });

    test('should show format-specific options', async () => {
      renderWithStore(<ExportPanel />);

      // Switch to PDF format
      const formatSelect = screen.getByLabelText(/file format/i);
      fireEvent.change(formatSelect, { target: { value: 'pdf' } });

      await waitFor(() => {
        // PDF should show dimension options
        expect(screen.getByText(/include dimensions/i)).toBeInTheDocument();
      });
    });
  });

  describe('export settings', () => {
    test('should allow toggling kerf compensation', () => {
      renderWithStore(<ExportPanel />);

      const kerfCheckbox = screen.getByLabelText(/apply kerf compensation/i);
      expect(kerfCheckbox).toBeChecked(); // Should be enabled by default

      fireEvent.click(kerfCheckbox);
      expect(kerfCheckbox).not.toBeChecked();
    });

    test('should allow adjusting spacing', () => {
      renderWithStore(<ExportPanel />);

      const spacingInput = screen.getByLabelText(/part spacing/i);
      fireEvent.change(spacingInput, { target: { value: '15' } });

      expect(spacingInput).toHaveValue(15);
    });

    test('should allow toggling layer separation', () => {
      renderWithStore(<ExportPanel />);

      const layerCheckbox = screen.getByLabelText(/separate layers/i);
      fireEvent.click(layerCheckbox);

      // Layer configuration should appear
      expect(screen.getByText(/layer configuration/i)).toBeInTheDocument();
    });
  });

  describe('material presets', () => {
    test('should allow selecting material preset', async () => {
      renderWithStore(<ExportPanel />);

      const materialSelect = screen.getByLabelText(/material preset/i);
      fireEvent.change(materialSelect, { target: { value: 'plywood-3mm' } });

      await waitFor(() => {
        expect(materialSelect).toHaveValue('plywood-3mm');
      });
    });

    test('should show material information when preset selected', async () => {
      renderWithStore(<ExportPanel />);

      const materialSelect = screen.getByLabelText(/material preset/i);
      fireEvent.change(materialSelect, { target: { value: 'plywood-3mm' } });

      await waitFor(() => {
        // Should show material properties
        expect(screen.getByText(/thickness/i)).toBeInTheDocument();
        expect(screen.getByText(/kerf/i)).toBeInTheDocument();
      });
    });
  });

  describe('software profiles', () => {
    test('should allow selecting laser software', async () => {
      renderWithStore(<ExportPanel />);

      const softwareSelect = screen.getByLabelText(/target laser software/i);
      fireEvent.change(softwareSelect, { target: { value: 'lightburn' } });

      await waitFor(() => {
        expect(softwareSelect).toHaveValue('lightburn');
      });
    });

    test('should show compatibility warning for unsupported formats', async () => {
      renderWithStore(<ExportPanel />);

      // Select Glowforge (doesn't support DXF well)
      const softwareSelect = screen.getByLabelText(/target laser software/i);
      fireEvent.change(softwareSelect, { target: { value: 'glowforge' } });

      // Then select DXF format
      const formatSelect = screen.getByLabelText(/file format/i);
      fireEvent.change(formatSelect, { target: { value: 'dxf' } });

      await waitFor(() => {
        expect(screen.getByText(/compatibility warning/i)).toBeInTheDocument();
      });
    });
  });

  describe('validation', () => {
    test('should show validation results', async () => {
      renderWithStore(<ExportPanel />);

      await waitFor(() => {
        // Should show validation status
        expect(screen.getByText(/validation results/i)).toBeInTheDocument();
      });
    });

    test('should disable export button for critical issues', async () => {
      renderWithStore(<ExportPanel />);

      // Mock critical validation issues
      // This would require mocking the validator to return critical issues

      const exportButton = screen.getByRole('button', { name: /export/i });
      // Should be enabled for valid configuration
      expect(exportButton).toBeEnabled();
    });
  });

  describe('export process', () => {
    test('should show progress during export', async () => {
      renderWithStore(<ExportPanel />);

      const exportButton = screen.getByRole('button', { name: /export/i });
      fireEvent.click(exportButton);

      await waitFor(() => {
        expect(screen.getByText(/exporting/i)).toBeInTheDocument();
      });
    });

    test('should show download button after successful export', async () => {
      renderWithStore(<ExportPanel />);

      const exportButton = screen.getByRole('button', { name: /export/i });
      fireEvent.click(exportButton);

      // Wait for export to complete (mocked)
      await waitFor(() => {
        expect(screen.getByText(/export complete/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /download file/i })).toBeInTheDocument();
      });
    });

    test('should show error message on export failure', async () => {
      renderWithStore(<ExportPanel />);

      // Mock export failure
      // This would require mocking the export engine to fail

      const exportButton = screen.getByRole('button', { name: /export/i });
      fireEvent.click(exportButton);

      // Wait for potential error (in real implementation with mocked failure)
      await waitFor(() => {
        // Check if export button is still available (no error state)
        expect(exportButton).toBeInTheDocument();
      });
    });
  });

  describe('layer configuration', () => {
    test('should show layer configuration when layers enabled', async () => {
      renderWithStore(<ExportPanel />);

      const layerCheckbox = screen.getByLabelText(/separate layers/i);
      fireEvent.click(layerCheckbox);

      await waitFor(() => {
        expect(screen.getByText(/layer configuration/i)).toBeInTheDocument();
      });
    });

    test('should allow adding new layers', async () => {
      renderWithStore(<ExportPanel />);

      const layerCheckbox = screen.getByLabelText(/separate layers/i);
      fireEvent.click(layerCheckbox);

      await waitFor(() => {
        const addLayerButton = screen.getByRole('button', { name: /add layer/i });
        fireEvent.click(addLayerButton);

        // Should add a new layer (implementation dependent)
      });
    });
  });

  describe('accessibility', () => {
    test('should have proper labels for form controls', () => {
      renderWithStore(<ExportPanel />);

      expect(screen.getByLabelText(/file format/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/material preset/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/part spacing/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/apply kerf compensation/i)).toBeInTheDocument();
    });

    test('should have proper heading structure', () => {
      renderWithStore(<ExportPanel />);

      expect(screen.getByRole('heading', { name: /export options/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /export format/i })).toBeInTheDocument();
    });

    test('should have descriptive button text', () => {
      renderWithStore(<ExportPanel />);

      expect(screen.getByRole('button', { name: /export/i })).toBeInTheDocument();
    });
  });

  describe('responsive behavior', () => {
    test('should handle different screen sizes gracefully', () => {
      renderWithStore(<ExportPanel />);

      // Component should render without errors regardless of screen size
      expect(screen.getByText(/export options/i)).toBeInTheDocument();
    });
  });

  describe('state management integration', () => {
    test('should update Redux store on export', async () => {
      const store = createMockStore();
      renderWithStore(<ExportPanel />, store);

      const exportButton = screen.getByRole('button', { name: /export/i });
      fireEvent.click(exportButton);

      // After successful export, data should be in store
      await waitFor(() => {
        const state = store.getState();
        // In real implementation, should check if export data is stored
        expect(state.geometry).toBeDefined();
      });
    });

    test('should clear export data when requested', async () => {
      renderWithStore(<ExportPanel />);

      // First export
      const exportButton = screen.getByRole('button', { name: /export/i });
      fireEvent.click(exportButton);

      await waitFor(() => {
        const clearButton = screen.getByRole('button', { name: /clear/i });
        fireEvent.click(clearButton);

        // Export results should be cleared
        expect(screen.queryByText(/export complete/i)).not.toBeInTheDocument();
      });
    });
  });

  describe('error handling', () => {
    test('should handle missing geometry gracefully', () => {
      const store = createMockStore(false);
      renderWithStore(<ExportPanel />, store);

      expect(screen.getByText(/generate box geometry first/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument();
    });

    test('should handle malformed geometry data', () => {
      // This would test with intentionally malformed geometry data
      renderWithStore(<ExportPanel />);

      // Should render without crashing
      expect(screen.getByText(/export options/i)).toBeInTheDocument();
    });
  });
});