/**
 * Tests for Preview Panel Component
 * Ensures proper integration of 2D and 3D previews with performance monitoring
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PreviewPanel from '../PreviewPanel';
import type { BoxGeometry, MaterialGeometry, BoxFace } from '@/types/geometry';

// Mock the preview components
vi.mock('../Preview2D', () => ({
  default: vi.fn(({ geometry, options, onPathSelect, onExportSVG }) => (
    <div data-testid="preview-2d">
      <span>2D Preview</span>
      <button onClick={() => onPathSelect?.('test-path', 'test-face')}>
        Select Path
      </button>
      <button onClick={() => onExportSVG?.()}>Export SVG</button>
      {geometry && <span>Geometry: {geometry.id}</span>}
      <span>Show Kerf: {options.showKerf ? 'true' : 'false'}</span>
    </div>
  )),
}));

vi.mock('../Preview3D', () => ({
  default: vi.fn(({ geometry, options, onFaceSelect }) => (
    <div data-testid="preview-3d">
      <span>3D Preview</span>
      <button onClick={() => onFaceSelect?.('test-face')}>
        Select Face
      </button>
      {geometry && <span>Geometry: {geometry.id}</span>}
      <span>Wireframe: {options.showWireframe ? 'true' : 'false'}</span>
    </div>
  )),
}));

// Mock useDebounce hook
vi.mock('@/hooks/useDebounce', () => ({
  useDebounce: vi.fn((value, delay) => value),
}));

describe('PreviewPanel', () => {
  let testGeometry: BoxGeometry;
  let mockOnExportSVG: ReturnType<typeof vi.fn>;
  let mockOnFaceSelect: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    const testMaterial: MaterialGeometry = {
      thickness: 3,
      kerf: 0.2,
      burn: 0.1,
      minFeatureSize: 1,
    };

    const testBoxFace: BoxFace = {
      id: 'test-face',
      type: 'front',
      width: 60,
      height: 40,
      thickness: 3,
      joints: [],
      holes: [],
      engravings: [],
    };

    testGeometry = {
      id: 'test-geometry',
      dimensions: { width: 60, height: 40, depth: 30 },
      material: testMaterial,
      faces: [testBoxFace],
      joints: [],
      boundingBox: { topLeft: { x: 0, y: 0 }, width: 60, height: 40 },
      totalArea: 2400,
      estimatedCutTime: 5,
    };

    mockOnExportSVG = vi.fn();
    mockOnFaceSelect = vi.fn();

    // Clear all mocks
    vi.clearAllMocks();
  });

  describe('View Switching', () => {
    it('should render split view by default', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByTestId('preview-2d')).toBeInTheDocument();
      expect(screen.getByTestId('preview-3d')).toBeInTheDocument();
      expect(screen.getByText('2D Layout')).toBeInTheDocument();
      expect(screen.getByText('3D Assembly')).toBeInTheDocument();
    });

    it('should switch to 2D only view', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const tab2D = screen.getByText('2D');
      fireEvent.click(tab2D);

      expect(screen.getByTestId('preview-2d')).toBeInTheDocument();
      expect(screen.queryByTestId('preview-3d')).not.toBeInTheDocument();
      expect(screen.queryByText('2D Layout')).not.toBeInTheDocument();
      expect(screen.queryByText('3D Assembly')).not.toBeInTheDocument();
    });

    it('should switch to 3D only view', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const tab3D = screen.getByText('3D');
      fireEvent.click(tab3D);

      expect(screen.queryByTestId('preview-2d')).not.toBeInTheDocument();
      expect(screen.getByTestId('preview-3d')).toBeInTheDocument();
      expect(screen.queryByText('2D Layout')).not.toBeInTheDocument();
      expect(screen.queryByText('3D Assembly')).not.toBeInTheDocument();
    });

    it('should return to split view', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      // Switch to 2D only
      fireEvent.click(screen.getByText('2D'));
      expect(screen.queryByTestId('preview-3d')).not.toBeInTheDocument();

      // Switch back to split
      fireEvent.click(screen.getByText('Split'));
      expect(screen.getByTestId('preview-2d')).toBeInTheDocument();
      expect(screen.getByTestId('preview-3d')).toBeInTheDocument();
    });

    it('should highlight active tab', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const splitTab = screen.getByText('Split').closest('button');
      expect(splitTab).toHaveClass('active');

      const tab2D = screen.getByText('2D').closest('button');
      fireEvent.click(tab2D);

      expect(tab2D).toHaveClass('active');
      expect(splitTab).not.toHaveClass('active');
    });
  });

  describe('Options Control', () => {
    it('should render 2D specific options in 2D view', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      fireEvent.click(screen.getByText('2D'));

      expect(screen.getByLabelText('Kerf')).toBeInTheDocument();
      expect(screen.getByLabelText('Guides')).toBeInTheDocument();
      expect(screen.getByLabelText('Labels')).toBeInTheDocument();
    });

    it('should render 3D specific options in 3D view', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      fireEvent.click(screen.getByText('3D'));

      expect(screen.getByLabelText('Wireframe')).toBeInTheDocument();
      expect(screen.getByLabelText('Auto Rotate')).toBeInTheDocument();
    });

    it('should render both option sets in split view', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByLabelText('Kerf')).toBeInTheDocument();
      expect(screen.getByLabelText('Guides')).toBeInTheDocument();
      expect(screen.getByLabelText('Labels')).toBeInTheDocument();
      expect(screen.getByLabelText('Wireframe')).toBeInTheDocument();
      expect(screen.getByLabelText('Auto Rotate')).toBeInTheDocument();
    });

    it('should update 2D options correctly', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const kerfCheckbox = screen.getByLabelText('Kerf');
      fireEvent.click(kerfCheckbox);

      expect(screen.getByText('Show Kerf: true')).toBeInTheDocument();
    });

    it('should update 3D options correctly', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const wireframeCheckbox = screen.getByLabelText('Wireframe');
      fireEvent.click(wireframeCheckbox);

      expect(screen.getByText('Wireframe: true')).toBeInTheDocument();
    });
  });

  describe('Performance Monitoring', () => {
    it('should display performance badge', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByText(/FPS/)).toBeInTheDocument();
    });

    it('should allow performance mode selection', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const performanceSelect = screen.getByDisplayValue('High Quality');
      fireEvent.change(performanceSelect, { target: { value: 'medium' } });

      expect(performanceSelect).toHaveValue('medium');
    });

    it('should show different performance options', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const performanceSelect = screen.getByDisplayValue('High Quality');
      const options = performanceSelect.querySelectorAll('option');

      expect(options).toHaveLength(3);
      expect(options[0]).toHaveTextContent('High Quality');
      expect(options[1]).toHaveTextContent('Balanced');
      expect(options[2]).toHaveTextContent('Performance');
    });
  });

  describe('Controls Visibility', () => {
    it('should show controls by default', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByText('2D')).toBeInTheDocument();
      expect(screen.getByText('3D')).toBeInTheDocument();
      expect(screen.getByText('Split')).toBeInTheDocument();
    });

    it('should hide controls when toggle is clicked', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const hideButton = screen.getByTitle('Hide Controls (Ctrl+H)');
      fireEvent.click(hideButton);

      expect(screen.queryByText('2D')).not.toBeInTheDocument();
      expect(screen.queryByText('3D')).not.toBeInTheDocument();
      expect(screen.queryByText('Split')).not.toBeInTheDocument();
    });

    it('should show show-controls button when controls are hidden', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const hideButton = screen.getByTitle('Hide Controls (Ctrl+H)');
      fireEvent.click(hideButton);

      expect(screen.getByTitle('Show Controls (Ctrl+H)')).toBeInTheDocument();
    });

    it('should restore controls when show button is clicked', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      // Hide controls
      const hideButton = screen.getByTitle('Hide Controls (Ctrl+H)');
      fireEvent.click(hideButton);

      // Show controls
      const showButton = screen.getByTitle('Show Controls (Ctrl+H)');
      fireEvent.click(showButton);

      expect(screen.getByText('2D')).toBeInTheDocument();
      expect(screen.getByText('3D')).toBeInTheDocument();
      expect(screen.getByText('Split')).toBeInTheDocument();
    });
  });

  describe('Face Selection', () => {
    it('should handle face selection from 2D preview', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const selectPathButton = screen.getByText('Select Path');
      fireEvent.click(selectPathButton);

      expect(mockOnFaceSelect).toHaveBeenCalledWith('test-face');
      expect(screen.getByText('Selected:')).toBeInTheDocument();
      expect(screen.getByText('TEST-FACE')).toBeInTheDocument();
    });

    it('should handle face selection from 3D preview', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const selectFaceButton = screen.getByText('Select Face');
      fireEvent.click(selectFaceButton);

      expect(mockOnFaceSelect).toHaveBeenCalledWith('test-face');
      expect(screen.getByText('Selected:')).toBeInTheDocument();
      expect(screen.getByText('TEST-FACE')).toBeInTheDocument();
    });
  });

  describe('SVG Export', () => {
    it('should handle SVG export', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      const exportButton = screen.getByText('Export SVG');
      fireEvent.click(exportButton);

      expect(mockOnExportSVG).toHaveBeenCalledTimes(1);
    });
  });

  describe('Loading State', () => {
    it('should show loading overlay when isLoading is true', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          isLoading={true}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByText('Updating preview...')).toBeInTheDocument();
    });

    it('should not show loading overlay when isLoading is false', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          isLoading={false}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.queryByText('Updating preview...')).not.toBeInTheDocument();
    });
  });

  describe('Keyboard Shortcuts', () => {
    it('should switch to 2D view on Ctrl+1', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      fireEvent.keyDown(window, { key: '1', ctrlKey: true });

      expect(screen.getByTestId('preview-2d')).toBeInTheDocument();
      expect(screen.queryByTestId('preview-3d')).not.toBeInTheDocument();
    });

    it('should switch to 3D view on Ctrl+2', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      fireEvent.keyDown(window, { key: '2', ctrlKey: true });

      expect(screen.queryByTestId('preview-2d')).not.toBeInTheDocument();
      expect(screen.getByTestId('preview-3d')).toBeInTheDocument();
    });

    it('should switch to split view on Ctrl+3', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      // First switch to different view
      fireEvent.keyDown(window, { key: '1', ctrlKey: true });

      // Then switch to split
      fireEvent.keyDown(window, { key: '3', ctrlKey: true });

      expect(screen.getByTestId('preview-2d')).toBeInTheDocument();
      expect(screen.getByTestId('preview-3d')).toBeInTheDocument();
    });

    it('should toggle controls on Ctrl+H', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      // Hide controls
      fireEvent.keyDown(window, { key: 'h', ctrlKey: true });
      expect(screen.queryByText('2D')).not.toBeInTheDocument();

      // Show controls
      fireEvent.keyDown(window, { key: 'h', ctrlKey: true });
      expect(screen.getByText('2D')).toBeInTheDocument();
    });
  });

  describe('Geometry Updates', () => {
    it('should handle geometry prop changes', () => {
      const { rerender } = render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByText('Geometry: test-geometry')).toBeInTheDocument();

      const updatedGeometry = {
        ...testGeometry,
        id: 'updated-geometry',
      };

      rerender(
        <PreviewPanel
          geometry={updatedGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      expect(screen.getByText('Geometry: updated-geometry')).toBeInTheDocument();
    });

    it('should handle null geometry', () => {
      render(
        <PreviewPanel
          geometry={null}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      // Should still render the component structure
      expect(screen.getByText('2D')).toBeInTheDocument();
      expect(screen.getByText('3D')).toBeInTheDocument();
      expect(screen.getByText('Split')).toBeInTheDocument();
    });
  });

  describe('Responsive Behavior', () => {
    it('should handle window resize', () => {
      render(
        <PreviewPanel
          geometry={testGeometry}
          onExportSVG={mockOnExportSVG}
          onFaceSelect={mockOnFaceSelect}
        />
      );

      // Simulate window resize
      global.innerWidth = 768;
      global.innerHeight = 600;
      fireEvent(window, new Event('resize'));

      // Component should still be rendered
      expect(screen.getByTestId('preview-2d')).toBeInTheDocument();
      expect(screen.getByTestId('preview-3d')).toBeInTheDocument();
    });
  });
});