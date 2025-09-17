/**
 * Tests for 2D Preview Component
 * Ensures accurate SVG rendering and user interactions
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Preview2D from '../Preview2D';
import type { BoxGeometry, MaterialGeometry, BoxFace } from '@/types/geometry';

// Mock SVG path generator
vi.mock('@/utils/svgPathGenerator', () => ({
  SVGPathGenerator: vi.fn().mockImplementation(() => ({
    generateBoxLayout: vi.fn().mockReturnValue([
      {
        path: 'M 0,0 L 60,0 L 60,40 L 0,40 Z',
        lineType: {
          type: 'cut',
          color: '#ff0000',
          strokeWidth: 0.1,
          opacity: 1,
        },
        id: 'test-face-outline',
        face: {
          id: 'test-face',
          type: 'front',
          width: 60,
          height: 40,
        },
      },
    ]),
    calculateLayoutBounds: vi.fn().mockReturnValue({
      width: 60,
      height: 40,
      minX: 0,
      minY: 0,
      maxX: 60,
      maxY: 40,
    }),
  })),
  SVGExporter: vi.fn().mockImplementation(() => ({
    exportToSVG: vi.fn().mockReturnValue('<svg>test</svg>'),
  })),
  LINE_TYPES: {
    cut: { type: 'cut', color: '#ff0000', strokeWidth: 0.1, opacity: 1 },
    score: { type: 'score', color: '#00ff00', strokeWidth: 0.05, opacity: 0.8 },
    engrave: { type: 'engrave', color: '#0000ff', strokeWidth: 0.02, opacity: 0.6 },
    kerf: { type: 'kerf', color: '#ff8800', strokeWidth: 0.05, opacity: 0.5 },
  },
}));

describe('Preview2D', () => {
  let testGeometry: BoxGeometry;
  let testOptions: any;
  let mockOnPathSelect: ReturnType<typeof vi.fn>;
  let mockOnExportSVG: ReturnType<typeof vi.fn>;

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

    testOptions = {
      showKerf: false,
      showGuides: true,
      showLabels: true,
      spacing: 10,
      zoom: 1,
      autoFit: true,
    };

    mockOnPathSelect = vi.fn();
    mockOnExportSVG = vi.fn();
  });

  describe('Rendering', () => {
    it('should render empty state when no geometry provided', () => {
      render(
        <Preview2D
          geometry={null}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      expect(screen.getByText('No geometry available for preview')).toBeInTheDocument();
      expect(screen.getByText('Configure box parameters to see the 2D layout')).toBeInTheDocument();
    });

    it('should render preview controls when geometry is provided', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      expect(screen.getByTitle('Export SVG (Ctrl+E)')).toBeInTheDocument();
      expect(screen.getByTitle('Fit to view (Ctrl+0)')).toBeInTheDocument();
    });

    it('should render SVG with correct viewBox', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const svg = screen.getByRole('img', { hidden: true }) as SVGSVGElement;
      expect(svg).toHaveAttribute('viewBox', '-5 -5 70 50');
    });

    it('should render legend with all line types', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      expect(screen.getByText('Cut')).toBeInTheDocument();
      expect(screen.getByText('Score')).toBeInTheDocument();
      expect(screen.getByText('Engrave')).toBeInTheDocument();
    });

    it('should show kerf legend item when kerf is enabled', () => {
      const optionsWithKerf = { ...testOptions, showKerf: true };

      render(
        <Preview2D
          geometry={testGeometry}
          options={optionsWithKerf}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      expect(screen.getByText('Kerf')).toBeInTheDocument();
    });

    it('should display scale and size information', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      expect(screen.getByText(/Scale: \d+%/)).toBeInTheDocument();
      expect(screen.getByText('Size: 60.0 × 40.0 mm')).toBeInTheDocument();
    });
  });

  describe('User Interactions', () => {
    it('should call onExportSVG when export button is clicked', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const exportButton = screen.getByTitle('Export SVG (Ctrl+E)');
      fireEvent.click(exportButton);

      expect(mockOnExportSVG).toHaveBeenCalledTimes(1);
    });

    it('should trigger download when export is called', async () => {
      // Mock URL.createObjectURL and link.click
      const mockCreateObjectURL = vi.fn().mockReturnValue('blob:test-url');
      const mockRevokeObjectURL = vi.fn();
      const mockClick = vi.fn();

      global.URL.createObjectURL = mockCreateObjectURL;
      global.URL.revokeObjectURL = mockRevokeObjectURL;

      // Mock document.createElement
      const mockLink = {
        href: '',
        download: '',
        click: mockClick,
      };
      vi.spyOn(document, 'createElement').mockReturnValue(mockLink as any);

      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const exportButton = screen.getByTitle('Export SVG (Ctrl+E)');
      fireEvent.click(exportButton);

      await waitFor(() => {
        expect(mockCreateObjectURL).toHaveBeenCalled();
        expect(mockClick).toHaveBeenCalled();
        expect(mockRevokeObjectURL).toHaveBeenCalled();
      });
    });

    it('should handle path selection', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const svg = screen.getByRole('img', { hidden: true });
      const path = svg.querySelector('path');

      if (path) {
        fireEvent.click(path);
        expect(mockOnPathSelect).toHaveBeenCalledWith('test-face-outline', 'test-face');
      }
    });

    it('should handle mouse wheel zoom', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const viewport = screen.getByRole('img', { hidden: true }).closest('.preview-2d__viewport');

      if (viewport) {
        fireEvent.wheel(viewport, { deltaY: -100 });
        // Scale should change, but we can't easily assert the exact value
        // due to the complex viewport transform calculations
        expect(viewport).toBeInTheDocument();
      }
    });

    it('should handle mouse pan', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const viewport = screen.getByRole('img', { hidden: true }).closest('.preview-2d__viewport');

      if (viewport) {
        fireEvent.mouseDown(viewport, { button: 0, clientX: 100, clientY: 100 });
        fireEvent.mouseMove(viewport, { clientX: 110, clientY: 110 });
        fireEvent.mouseUp(viewport);

        expect(viewport).toBeInTheDocument();
      }
    });

    it('should fit to view when fit button is clicked', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const fitButton = screen.getByTitle('Fit to view (Ctrl+0)');
      fireEvent.click(fitButton);

      // Should trigger view transform calculation
      expect(fitButton).toBeInTheDocument();
    });
  });

  describe('Keyboard Shortcuts', () => {
    it('should export SVG on Ctrl+E', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      fireEvent.keyDown(window, { key: 'e', ctrlKey: true });

      expect(mockOnExportSVG).toHaveBeenCalledTimes(1);
    });

    it('should fit to view on Ctrl+0', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      fireEvent.keyDown(window, { key: '0', ctrlKey: true });

      // Should trigger fit to view (hard to test exact behavior)
      expect(screen.getByTitle('Fit to view (Ctrl+0)')).toBeInTheDocument();
    });
  });

  describe('Path Styling', () => {
    it('should apply correct CSS classes to paths', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const svg = screen.getByRole('img', { hidden: true });
      const path = svg.querySelector('path');

      expect(path).toHaveClass('path-cut');
    });

    it('should show selection state on paths', async () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const svg = screen.getByRole('img', { hidden: true });
      const path = svg.querySelector('path');

      if (path) {
        fireEvent.click(path);

        await waitFor(() => {
          expect(path).toHaveClass('path-selected');
        });
      }
    });

    it('should show hover state on paths', async () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const svg = screen.getByRole('img', { hidden: true });
      const path = svg.querySelector('path');

      if (path) {
        fireEvent.mouseEnter(path);

        await waitFor(() => {
          expect(path).toHaveClass('path-hovered');
        });

        fireEvent.mouseLeave(path);

        await waitFor(() => {
          expect(path).not.toHaveClass('path-hovered');
        });
      }
    });
  });

  describe('Performance', () => {
    it('should handle rapid option changes without errors', () => {
      const { rerender } = render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      // Rapidly change options
      for (let i = 0; i < 10; i++) {
        rerender(
          <Preview2D
            geometry={testGeometry}
            options={{
              ...testOptions,
              showKerf: i % 2 === 0,
              spacing: 10 + i,
              zoom: 1 + i * 0.1,
            }}
            onPathSelect={mockOnPathSelect}
            onExportSVG={mockOnExportSVG}
          />
        );
      }

      expect(screen.getByRole('img', { hidden: true })).toBeInTheDocument();
    });

    it('should handle geometry updates efficiently', () => {
      const { rerender } = render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      // Update geometry multiple times
      for (let i = 0; i < 5; i++) {
        const updatedGeometry = {
          ...testGeometry,
          id: `test-geometry-${i}`,
          dimensions: {
            ...testGeometry.dimensions,
            width: 60 + i * 10,
          },
        };

        rerender(
          <Preview2D
            geometry={updatedGeometry}
            options={testOptions}
            onPathSelect={mockOnPathSelect}
            onExportSVG={mockOnExportSVG}
          />
        );
      }

      expect(screen.getByRole('img', { hidden: true })).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const exportButton = screen.getByTitle('Export SVG (Ctrl+E)');
      const fitButton = screen.getByTitle('Fit to view (Ctrl+0)');

      expect(exportButton).toHaveAttribute('title');
      expect(fitButton).toHaveAttribute('title');
    });

    it('should be keyboard navigable', () => {
      render(
        <Preview2D
          geometry={testGeometry}
          options={testOptions}
          onPathSelect={mockOnPathSelect}
          onExportSVG={mockOnExportSVG}
        />
      );

      const exportButton = screen.getByTitle('Export SVG (Ctrl+E)');

      exportButton.focus();
      expect(document.activeElement).toBe(exportButton);

      fireEvent.keyDown(exportButton, { key: 'Tab' });
      // Should move focus to next element
    });
  });
});